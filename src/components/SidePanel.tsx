import { useEffect, useMemo, useState, type MouseEvent as RMouseEvent, type ReactNode } from "react";
import { fmtEnergy, fmtKw, fmtMoney, keyLabel, nf1, nf2, nfInt } from "../lib/format";
import { histOf } from "../lib/selectors";
import { useStore } from "../store";
import { useVisible } from "../lib/useVisible";
import { Chart } from "./Chart";
import { SIN_PRECIO_TXT } from "../lib/constants";
import { FeatChips, endLabel, histStats, ventana12 } from "./common";

function Box(p: { lab: string; v: number; f: (v: number) => string; unit: string; na: string; n: number; nota?: string }) {
  return (
    <div className="sbox">
      <div className="lab">{p.lab}</div>
      {isFinite(p.v)
        ? <><div className="num">{p.f(p.v)}<small>{p.unit}</small></div>{p.n < 12 && <div className="flag">{p.n} de 12 meses con dato</div>}
          {p.nota && <div className="flag">{p.nota}</div>}</>
        : <div className="num na">{p.na}</div>}
    </div>
  );
}

export function SidePanel() {
  const model = useStore((s) => s.model);
  const selected = useStore((s) => s.selected);
  const month = useStore((s) => s.month);
  const vis = useVisible();
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  const open = selected >= 0 && !!model;

  // La hoja de estilos usa la clase del body para abrir el panel y apartar el panel inferior
  useEffect(() => { document.body.classList.toggle("panel-open", open); }, [open]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && useStore.getState().selected >= 0) useStore.getState().select(-1); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  // Si un filtro deja fuera al inmueble seleccionado, el panel se cierra
  useEffect(() => { if (vis && selected >= 0 && !vis.passes(selected)) useStore.getState().select(-1); }, [vis, selected]);

  const p = model && selected >= 0 ? model.props[selected] : null;
  const hist = useMemo(() => (model && p ? histOf(model, p.i) : []), [model, p]);

  let head: ReactNode = null, body: ReactNode = null;
  if (model && p) {
    const zone = model.zones.find((z) => z.id === p.zone);
    const sub = p.sub >= 0 ? model.subs[p.sub] : undefined;
    const st = histStats(hist), v12 = ventana12(hist), s12 = histStats(v12.h);
    const det: [string, string][] = [
      ["Dependencia", p.dependencia], ["Zona de Agrupación", (zone ? zone.nombre : "—") + (sub && !sub.single ? " · " + sub.nombre : "")],
      ...(p.region ? [[p.regionTipo, p.region] as [string, string]] : []), ["Municipio", p.municipio || "—"], ["RPU", p.rpu || "—"],
      // División y zona de distribución de CFE (del código de la cuenta). El número de zona se repite entre divisiones
      ["División CFE", p.division || "Sin recibo"], ["Zona de distribución", p.zonaDist || "Sin recibo"],
      ["Fin del último recibo", endLabel(p, model)],
      ["Meses en la línea de tiempo", `${model.months.filter((_, k) => isFinite(model.kwh[p.i * model.M + k]) || isFinite(model.imp[p.i * model.M + k])).length} de ${model.M}`]
    ];
    // Historial completo, mes a mes (los meses sin dato completo quedan como hueco)
    const keys: string[] = [];
    if (st.n) {
      let [y, m] = st.desde!.split("-").map(Number);
      while (`${y}-${String(m).padStart(2, "0")}` <= st.hasta!) { keys.push(`${y}-${String(m).padStart(2, "0")}`); if (m === 12) { y++; m = 1; } else m++; }
    }
    const byKey = new Map(hist.map((r) => [r.key, r]));
    const serie = (f: (r: (typeof hist)[number]) => number) => keys.map((k) => { const r = byKey.get(k); return r ? f(r) : NaN; });
    const nota = (f: (r: (typeof hist)[number]) => string | null) => keys.map((k) => { const r = byKey.get(k); return r ? f(r) : null; });
    const estimados = hist.some((r) => r.est);
    const selKey = model.months[month].key;
    const tIndex = new Map(model.months.map((m, k) => [m.key, k]));
    const prom = (todo: number, doce: number, n12: number) => ({ todo, doce, n12, ini: v12.ini });
    const common = { keys, selKey, tIndex };

    head = (
      <>
        <h2>{p.nombre}</h2>
        <div className="addr">{p.direccion}</div>
        <div className="chips">
          {p.tarifa && <span className="chip">Tarifa {p.tarifa}</span>}
          <FeatChips p={p} />
          {p.confiable === true && <span className="chip ok">Ubicación confiable</span>}
          {p.confiable === false && <span className="chip">Ubicación sin confirmar</span>}
          {p.lectEst && <span className="chip est">Último recibo con lectura estimada</span>}
        </div>
      </>
    );
    body = (
      <>
        <dl className="details">{det.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <div className="summary">
          <Box lab="Consumo promedio" v={s12.kwh} f={(v) => nfInt.format(v)} unit="kWh/mes" na="Sin dato" n={s12.nk} />
          <Box lab="Demanda promedio" v={s12.kw} f={(v) => (v < 100 ? nf1 : nfInt).format(v)} unit="kW" na="Sin dato" n={s12.nw}
            nota={s12.nwe ? (s12.nwe === s12.nw ? "Estimada con el consumo" : `${s12.nwe} meses estimados con el consumo`) : undefined} />
          <Box lab="Costo promedio" v={s12.cos} f={(v) => "$" + nfInt.format(v)} unit="MXN/mes sin IVA" na="Sin dato" n={s12.nc}
            nota={s12.nCfe ? `${s12.nCfe} ${s12.nCfe === 1 ? "mes calculado" : "meses calculados"} con la tabla CFE` : undefined} />
          <Box lab="Precio promedio" v={s12.pr} f={(v) => "$" + nf2.format(v)} unit="por kWh sin IVA" na="Sin dato" n={s12.np} />
        </div>
        <div className="basis">
          {st.n
            ? <>Promedios de los últimos 12 meses ({keyLabel(v12.ini!)} – {keyLabel(v12.fin!)}) · historial completo: {st.n} meses desde {keyLabel(st.desde!)} · precio y costo sin IVA · la demanda y el costo son los mismos del tablero de recibos</>
            : "Sin historial registrado"}
          {estimados && <> · Los meses de lectura estimada no cuentan como consumo: CFE no leyó el medidor.</>}
          {isFinite(p.kwhEst) && <> El último recibo cobra energía sin imprimir kWh; por lo cobrado serían unos <b>{nfInt.format(p.kwhEst)} kWh</b> (estimación).</>}
        </div>
        <Chart {...common} title="Consumo" unit="kWh" vals={serie((r) => r.kwh)} color="#a9b6ee" fmt={fmtEnergy} emptyText="Sin historial registrado" prom={prom(st.kwh, s12.kwh, s12.nk)}
          notes={nota((r) => (r.est ? "lectura estimada (CFE no leyó el medidor)" : null))} />
        <Chart {...common} title="Demanda" unit="kW" vals={serie((r) => r.kw)} color="#f0b3c4" fmt={fmtKw}
          notes={nota((r) => (r.kwSrc === 2 ? "estimada con el consumo (la tarifa no mide demanda)"
            : r.kwFix ? `corregida: ${r.kwFix}${isFinite(r.kwOrig) ? ` (el recibo dice ${fmtKw(r.kwOrig)})` : ""}`
            : r.kwSrc === 0 && r.dud ? "demanda dudosa, sin meses válidos para reemplazarla" : null))}
          emptyText={!st.n ? "Sin historial registrado" : "Sin registros de demanda"} prom={prom(st.kw, s12.kw, s12.nw)} />
        <Chart {...common} title="Costo sin IVA" unit="MXN" vals={serie((r) => r.costo)} color="#9fd5bb" fmt={fmtMoney}
          notes={nota((r) => (r.cfe ? "calculado con la tabla oficial de CFE: el recibo no trae subtotal" : null))}
          emptyText={!st.n ? "Sin historial registrado" : "Sin montos facturados"} prom={prom(st.cos, s12.cos, s12.nc)} />
        <Chart {...common} title="Precio por kWh sin IVA" unit="MXN/kWh" vals={serie((r) => r.pr)} color="#f3cf96" fmt={(v) => "$" + nf2.format(v)}
          emptyText={st.n ? "Sin meses con precio comparable" : "Sin historial registrado"} prom={prom(st.pr, s12.pr, s12.np)}
          notes={nota((r) => (r.sinPr ? SIN_PRECIO_TXT[r.sinPr] : null))} />
      </>
    );
  }

  const onMove = (e: RMouseEvent) => {
    const b = (e.target as Element).closest?.(".bar") as SVGElement | null;
    setTip(b ? { text: b.dataset.tip ?? "", x: e.clientX, y: e.clientY } : null);
  };
  const onClick = (e: RMouseEvent) => {
    const b = (e.target as Element).closest?.(".bar") as SVGElement | null;
    if (b && b.dataset.k) useStore.getState().setMonth(+b.dataset.k);
  };

  return (
    <>
      <aside id="sidePanel" aria-label="Detalle del inmueble">
        <div className="sp-head" id="spHead">{head}</div>
        <button id="spClose" type="button" aria-label="Cerrar" onClick={() => useStore.getState().select(-1)}>×</button>
        <div className="sp-body" id="spBody" onMouseMove={onMove} onMouseLeave={() => setTip(null)} onClick={onClick}>{body}</div>
      </aside>
      {tip && <div id="chartTip" style={{ left: tip.x, top: tip.y }}>{tip.text}</div>}
    </>
  );
}
