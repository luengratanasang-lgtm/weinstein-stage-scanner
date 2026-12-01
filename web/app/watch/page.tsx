"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import StockTable from "@/components/StockTable";
import { useMarkets } from "@/components/useScan";
import { StarButton } from "@/components/WatchStar";
import { Icon, PageHead, Panel, StatTile } from "@/components/ui";
import { fmtDate, loadScan, STAGE, stockHref, type Row, type Stage } from "@/lib/data";
import { decodeList, encodeList, useWatchlist, watchKey, type WatchItem } from "@/lib/watchlist";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** Latest scan row of every watched stock, by "market:ticker". */
function useWatchRows(items: WatchItem[]) {
  const [rows, setRows] = useState<Record<string, Row> | null>(null);
  const marketIds = useMemo(() => [...new Set(items.map((x) => x.m))].sort().join(","), [items]);
  useEffect(() => {
    let live = true;
    const ids = marketIds ? marketIds.split(",") : [];
    Promise.all(
      ids.map((m) =>
        loadScan(m)
          .then((s) => s.rows.map((r) => ({ ...r, m })))
          .catch(() => [] as Row[]),
      ),
    ).then((parts) => {
      if (!live) return;
      const out: Record<string, Row> = {};
      for (const r of parts.flat()) out[watchKey(r.t, r.m)] = r;
      setRows(out);
    });
    return () => {
      live = false;
    };
  }, [marketIds]);
  return rows;
}

function WatchView() {
  const watch = useWatchlist();
  const { items } = watch;
  const { markets } = useMarkets();
  const curByMarket = useMemo(() => Object.fromEntries(markets.map((m) => [m.id, m.cur])), [markets]);
  const byKey = useWatchRows(items);
  const added = useMemo(() => Object.fromEntries(items.map((x) => [watchKey(x.t, x.m), x])), [items]);

  // Entries added from a shared link (or before the scan loaded) get today's stage.
  useEffect(() => {
    if (!byKey) return;
    const stages: Record<string, Stage | null> = {};
    for (const x of items) if (x.st === null) stages[watchKey(x.t, x.m)] = byKey[watchKey(x.t, x.m)]?.st ?? null;
    watch.setStages(stages);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [byKey]);

  const rows = useMemo(
    () => (byKey ? items.map((x) => byKey[watchKey(x.t, x.m)]).filter((r): r is Row => !!r) : []),
    [byKey, items],
  );
  const missing = byKey ? items.filter((x) => !byKey[watchKey(x.t, x.m)]) : [];
  const sinceAdded = (r: Row) => {
    const a = added[watchKey(r.t, r.m ?? "us")];
    return a && a.st !== null && r.st !== null && a.st !== r.st ? a : null;
  };
  const changedNow = rows.filter((r) => r.chg);
  const changedSince = rows.filter((r) => !r.chg && sinceAdded(r));

  // Shared link: /watch/?add=us:AAPL,th:PTT.BK
  const params = useSearchParams();
  const incoming = useMemo(() => decodeList(params.get("add") ?? ""), [params]);
  const newOnes = incoming.filter((x) => !added[watchKey(x.t, x.m)]);
  const [copied, setCopied] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const shareLink = () => {
    const url = `${window.location.origin}${BASE}/watch/?add=${encodeURIComponent(encodeList(items))}`;
    navigator.clipboard
      ?.writeText(url)
      .then(() => setCopied("คัดลอกลิงก์แล้ว เปิดลิงก์นี้บนเครื่องอื่นเพื่อเพิ่มรายชื่อเดียวกัน"))
      .catch(() => setCopied(url));
    if (!navigator.clipboard) setCopied(url);
  };

  const extra = (r: Row) => {
    const a = added[watchKey(r.t, r.m ?? "us")];
    if (!a) return null;
    const moved = sinceAdded(r);
    return (
      <span className="note" title={`เพิ่มเมื่อ ${fmtDate(a.at)}`}>
        {moved && moved.st ? `ตอนเพิ่มเป็น ${STAGE[moved.st].code}` : `เพิ่ม ${fmtDate(a.at)}`}
      </span>
    );
  };
  const table = { market: "us", cur: "$", curByMarket, extra, pageSize: 100 };

  return (
    <>
      <PageHead
        eyebrow="รายการที่เก็บไว้ในเบราว์เซอร์นี้"
        title="Watchlist"
        subtitle="กดรูปดาวหน้าหุ้นตัวใดก็ได้ (ในตารางสแกนหรือหน้าหุ้น) เพื่อเพิ่ม · แถวสีเหลือง = สเตจเปลี่ยนสัปดาห์นี้ หรือต่างจากตอนที่เพิ่ม"
        actions={
          items.length ? (
            <>
              <button type="button" className="ss-btn ss-btn--secondary" onClick={shareLink}>
                <Icon name="link" />
                คัดลอกลิงก์ไปเปิดบนเครื่องอื่น
              </button>
              <button
                type="button"
                className="ss-btn ss-btn--ghost"
                onClick={() => {
                  if (confirmClear) {
                    watch.clear();
                    setConfirmClear(false);
                  } else setConfirmClear(true);
                }}
                onBlur={() => setConfirmClear(false)}
              >
                <Icon name="trash" />
                {confirmClear ? "กดอีกครั้งเพื่อลบทั้งหมด" : "ลบทั้งหมด"}
              </button>
            </>
          ) : null
        }
      />

      <div className="ss-page__body">
        {copied ? (
          <p className="note" style={{ wordBreak: "break-all" }} role="status">
            {copied}
          </p>
        ) : null}

        {newOnes.length ? (
          <section className="ss-panel ss-panel__body watchbar">
            <span>
              ลิงก์นี้มีหุ้นที่ยังไม่อยู่ใน watchlist {newOnes.length} ตัว:{" "}
              <span className="mono">
                {newOnes
                  .slice(0, 12)
                  .map((x) => x.t)
                  .join(", ")}
                {newOnes.length > 12 ? " …" : ""}
              </span>
            </span>
            <span className="ss-toolbar__spacer" />
            <button type="button" className="ss-btn ss-btn--primary" onClick={() => watch.addMany(newOnes)}>
              <Icon name="plus" />
              เพิ่มทั้งหมด
            </button>
          </section>
        ) : null}

        {!items.length ? (
          <div className="ss-panel empty">
            ยังไม่มีหุ้นใน watchlist · ไปที่ <Link href="/">หน้าสแกน</Link> แล้วกดรูปดาวหน้าชื่อหุ้น
          </div>
        ) : !byKey ? (
          <div className="ss-panel empty">กำลังโหลด…</div>
        ) : (
          <>
            <div className="ss-grid ss-grid--4">
              <StatTile label="หุ้นใน watchlist" value={items.length.toLocaleString()} />
              {([2, 4] as Stage[]).map((s) => (
                  <StatTile
                    key={s}
                    stage={s}
                    label={`${STAGE[s].code} · ${STAGE[s].th}`}
                    value={rows.filter((r) => r.st === s).length.toLocaleString()}
                  />
                ))}
              <StatTile label="เปลี่ยนสเตจสัปดาห์นี้" value={changedNow.length.toLocaleString()} />
            </div>

            <Panel flush title={`เปลี่ยนสเตจสัปดาห์นี้ (${changedNow.length})`}>
              <StockTable {...table} rows={changedNow} highlight={() => true} emptyText="สัปดาห์นี้ไม่มีตัวไหนเปลี่ยนสเตจ" />
            </Panel>

            {changedSince.length ? (
              <Panel flush title={`สเตจต่างจากตอนที่เพิ่ม (${changedSince.length})`}>
                <StockTable {...table} rows={changedSince} highlight={() => true} />
              </Panel>
            ) : null}

            <Panel
              flush
              title={`ทั้งหมด (${rows.length})`}
              footer={
                missing.length ? (
                  <>
                    ไม่พบในการสแกนล่าสุด {missing.length} ตัว (อาจหยุดซื้อขายหรือดึงข้อมูลไม่ได้):{" "}
                    {missing.map((x, i) => (
                      <span key={watchKey(x.t, x.m)}>
                        {i ? ", " : ""}
                        <Link href={stockHref(x.t, x.m)}>{x.t}</Link>{" "}
                        <StarButton t={x.t} on onToggle={() => watch.toggle(x.t, x.m)} />
                      </span>
                    ))}
                  </>
                ) : undefined
              }
            >
              <StockTable
                {...table}
                rows={rows}
                initialSort={null}
                stateKey="watch"
                highlight={(r) => r.chg || !!sinceAdded(r)}
              />
            </Panel>
          </>
        )}
      </div>
    </>
  );
}

export default function WatchPage() {
  return (
    <Suspense fallback={<div className="empty">กำลังโหลด…</div>}>
      <WatchView />
    </Suspense>
  );
}
