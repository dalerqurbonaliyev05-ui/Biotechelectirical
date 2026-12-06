import s from "./yuklama.module.css";

export function Legend({ real }: { real?: boolean }) {
  return (
    <div className={s.legend} aria-label="Shartli belgilar">
      <span><i className={`${s.sw} ${s.swDem}`} /> Talab (prognoz)</span>
      {real && <span><i className={`${s.sw} ${s.swReal}`} /> Talab (haqiqiy)</span>}
      <span><i className={`${s.sw} ${s.swShort}`} /> Yetishmovchilik</span>
      <span><i className={`${s.sw} ${s.swSurplus}`} /> Ortiqcha</span>
      <span><i className={`${s.sw} ${s.swChg}`} /> Akkumulyator zaryadi</span>
      <span>Rang — kompaniya, naqsh — turi (pastdan yuqoriga: arzondan qimmatga)</span>
    </div>
  );
}
