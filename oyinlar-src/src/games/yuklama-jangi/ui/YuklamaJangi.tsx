"use client";
// "Yuklama Jangi" — ilova ildizi: menyu, mahalliy o'yin (kompyuterga qarshi / bir qurilmada) va tahlil.
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { MAIN_SITE_HREF } from "@/lib/seo";
import { draftComplete, planComplete, scenarioOf } from "../engine/game";
import { money } from "../engine/explain";
import type { GameState } from "../engine/types";
import AnalysisView from "./AnalysisView";
import DraftView from "./DraftView";
import FinalView from "./FinalView";
import Modal from "./Modal";
import NewGameDialog, { type NewMode } from "./NewGameDialog";
import OperateView from "./OperateView";
import PlanView from "./PlanView";
import { GlossaryBody, RulesBody } from "./texts";
import { TutorialResult, TutorialSteps } from "./TutorialCard";
import { TUTORIAL, tutorialSession } from "./tutorial";
import { FIRM_COLORS, LogoMark } from "./theme";
import { goClass, leaveClass, useRoute } from "../online/route";
import { useLocalGame } from "./useLocalGame";
import s from "./yuklama.module.css";

const ClassroomApp = dynamic(() => import("../online/ui/ClassroomApp"), { ssr: false, loading: () => <p className={s.hint}>Sinf rejimi yuklanmoqda…</p> });

type Dlg = null | "rules" | "gloss" | "ai" | "hot" | "quit";

const PHASES: { id: GameState["phase"]; label: string }[] = [
  { id: "draft", label: "1. Bozor" },
  { id: "plan", label: "2. Rejalashtirish" },
  { id: "operate", label: "3. Ish" },
  { id: "settle", label: "4. Hisob-kitob" },
];

export default function YuklamaJangi() {
  const g = useLocalGame();
  const route = useRoute();
  const [dlg, setDlg] = useState<Dlg>(null);
  const [inMenu, setInMenu] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [showBand, setShowBand] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(t);
  }, [toast]);

  const act = (a: Parameters<typeof g.act>[0]) => {
    const e = g.act(a);
    if (e) setToast(e);
    return e;
  };

  const st = g.state;
  const sess = g.session;
  const showMenu = !st || !sess || inMenu;

  if (route.screen) return <div className={s.root}><ClassroomApp /></div>;

  return (
    <div className={s.root}>
      <div className={s.inner}>
        <header className={s.head}>
          <div className={s.brand}>
            <LogoMark size={44} />
            <div>
              <a className={s.back} href={MAIN_SITE_HREF}>← EnergyVibe</a>
              <h1 className={s.title}>Yuklama Jangi</h1>
              <div className={s.sub}>Sutkalik yuklama grafigi taxtasidagi energetik strategiya</div>
            </div>
          </div>
          <div className={s.toolbar}>
            <button type="button" className={s.tb} onClick={() => setDlg("rules")}>Qoidalar</button>
            <button type="button" className={s.tb} onClick={() => setDlg("gloss")}>Energetika lug&apos;ati</button>
            {route.inClass ? <button type="button" className={s.tb} onClick={leaveClass}>Menyu</button>
              : !showMenu && <button type="button" className={s.tb} onClick={() => setInMenu(true)}>Menyu</button>}
          </div>
        </header>

        {route.inClass ? (
          <ClassroomApp />
        ) : showMenu ? (
          <Menu
            canContinue={!!st && !!sess}
            onContinue={() => setInMenu(false)}
            onNew={(m) => setDlg(m)}
            onTutorial={(lv) => { g.start(tutorialSession(TUTORIAL[lv])); setInMenu(false); }}
            onQuit={() => { g.quit(); setInMenu(false); }}
            onClass={() => goClass()}
          />
        ) : (
          <Game g={g as Required<typeof g> & { state: GameState; session: NonNullable<typeof g.session> }} act={act} showBand={showBand} onToggleBand={() => setShowBand((b) => !b)} onMenu={() => setInMenu(true)} onError={setToast} />
        )}
      </div>

      {g.curtain !== null && sess && (
        <div className={s.curtain} role="dialog" aria-modal="true" aria-label="Qurilmani uzating">
          <span className={s.dot} style={{ background: FIRM_COLORS[g.curtain], width: 28, height: 28 }} />
          <h2>Qurilmani «{sess.names[g.curtain]}» ga uzating</h2>
          <p className={s.muted}>Boshqalar rejani ko&apos;rmasligi uchun ekran yopiq. Tayyor bo&apos;lsangiz bosing.</p>
          <button type="button" className={`${s.tb} ${s.tbGo}`} style={{ minHeight: 52, padding: "10px 28px" }} onClick={g.clearCurtain}>Men {sess.names[g.curtain]}man — davom etish</button>
        </div>
      )}

      <Modal open={dlg === "rules"} onClose={() => setDlg(null)} title="Qoidalar" wide><RulesBody /></Modal>
      <Modal open={dlg === "gloss"} onClose={() => setDlg(null)} title="Energetika lug'ati" wide><GlossaryBody /></Modal>
      <NewGameDialog mode="ai" open={dlg === "ai"} onClose={() => setDlg(null)} onStart={(x) => { g.start(x); setInMenu(false); setDlg(null); }} />
      <NewGameDialog mode="hot" open={dlg === "hot"} onClose={() => setDlg(null)} onStart={(x) => { g.start(x); setInMenu(false); setDlg(null); }} />
      {toast && <div className={s.toast} role="alert">{toast}</div>}
    </div>
  );
}

function Menu({ canContinue, onContinue, onNew, onTutorial, onQuit, onClass }: { canContinue: boolean; onContinue: () => void; onNew: (m: NewMode) => void; onTutorial: (i: number) => void; onQuit: () => void; onClass: () => void }) {
  return (
    <div>
      <div className={s.hero}>
        <h2 className={s.heroTitle}>Kunlik yuklamani ushlab tur.<br />Raqibdan oldin.</h2>
        <p className={s.heroLead}>
          Bir bozor, bir nechta kompaniya, 24 soat. Qurilmalar sotib oling, har bir soatga ish oynasini qo&apos;ying — narx esa arzon-qimmat tartibida shakllanadi.
          Talabni qoplay olmasangiz, butun tizim zarar ko&apos;radi.
        </p>
      </div>
      {canContinue && (
        <div className={`${s.card} ${s.cardGlow}`} style={{ marginBottom: 14, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
          <b>Tugallanmagan o&apos;yin bor.</b>
          <button type="button" className={`${s.tb} ${s.tbGo}`} onClick={onContinue}>Davom ettirish</button>
          <button type="button" className={`${s.tb} ${s.tbDanger}`} onClick={onQuit}>O&apos;yinni tashlash</button>
        </div>
      )}
      <h2 className={s.sectionTitle}>Mashq — 4 daraja</h2>
      <div className={s.menuGrid} style={{ marginBottom: 22 }}>
        {TUTORIAL.map((l, i) => (
          <button key={l.id} type="button" className={s.menuCard} onClick={() => onTutorial(i)}>
            <span className={s.menuTag}>mashq</span>
            <h3>{l.title}</h3>
            <span>{l.blurb}</span>
          </button>
        ))}
      </div>
      <h2 className={s.sectionTitle}>O&apos;yin</h2>
      <div className={s.menuGrid}>
        <button type="button" className={s.menuCard} onClick={() => onNew("ai")}>
          <span className={s.menuTag}>1 odam</span>
          <h3>Kompyuterga qarshi</h3>
          <span>Uch daraja: oson, o&apos;rta, kuchli. Kompyuter ham bozorda sotib oladi va reja tuzadi.</span>
        </button>
        <button type="button" className={s.menuCard} onClick={() => onNew("hot")}>
          <span className={s.menuTag}>2–4 odam</span>
          <h3>Bir qurilmada</h3>
          <span>Navbatma-navbat yoki yopiq rejim: qurilmani uzatib o&apos;ynang.</span>
        </button>
        <button type="button" className={s.menuCard} onClick={onClass}>
          <span className={s.menuTag}>sinf · onlayn</span>
          <h3>Sinf xonasi</h3>
          <span>O&apos;qituvchi xona ochadi, 2–4 jamoa (har birida 1–4 o&apos;quvchi) rollar bilan o&apos;ynaydi: Dispetcher, Stansiya, Prognoz, Iqtisodchi.</span>
        </button>
      </div>
    </div>
  );
}

function Game({ g, act, showBand, onToggleBand, onMenu, onError }: {
  g: ReturnType<typeof useLocalGame> & { state: GameState; session: NonNullable<ReturnType<typeof useLocalGame>["session"]> };
  act: (a: Parameters<ReturnType<typeof useLocalGame>["act"]>[0]) => string | null;
  showBand: boolean; onToggleBand: () => void; onMenu: () => void; onError: (e: string) => void;
}) {
  const { state: st, session, viewer } = g;
  const names = session.names;
  const closed = st.settings.planMode === "closed";
  const humanActor = (f: number | null) => f !== null && session.ctrl[f] === "human";
  const me = viewer;

  const phaseIdx = PHASES.findIndex((p) => p.id === st.phase);
  const nextPhase = () => act({ t: "advancePhase" });

  let body: React.ReactNode = null;
  let bar: React.ReactNode = null;

  const level = session.tutorial ? TUTORIAL.find((l) => l.id === session.tutorial) : undefined;
  const restart = (x: Parameters<typeof g.start>[0]) => g.start(x);
  if (st.phase === "draft") {
    body = <DraftView st={st} me={me} act={act} names={names} canAct={humanActor(st.turn)} thinking={g.thinking} onError={onError} />;
    if (draftComplete(st)) bar = <PhaseBar text="Bozor yopildi. Endi qurilmalarni ishga rejalashtiring." label="Rejalashtirishga o'tish" onGo={nextPhase} />;
  } else if (st.phase === "plan") {
    const myTurn = closed ? !st.firms[me].submitted && session.ctrl[me] === "human" : humanActor(st.turn) && st.turn === me;
    const waiting = closed
      ? "Boshqa kompaniyalar reja tuzmoqda…"
      : st.turn !== null ? `Navbat: ${names[st.turn]}${g.thinking === st.turn ? " — o'ylayapti…" : ""}` : undefined;
    if (level) bar = <TutorialSteps level={level} />;
    body = <PlanView key={`${st.round}-${me}`} st={st} me={me} act={act} names={names} showBand={showBand} onToggleBand={onToggleBand} canAct={myTurn} waitingText={waiting} />;
    if (planComplete(st)) bar = <>{level && <TutorialSteps level={level} />}<PhaseBar text="Hamma reja topshirdi." label="Ishni boshlash ▶" onGo={() => act({ t: "advancePhase" })} /></>;
  } else if (st.phase === "operate") {
    body = <OperateView key={st.round} st={st} names={names} onDone={nextPhase} />;
  } else if (st.phase === "settle") {
    if (level) bar = <TutorialResult st={st} level={level} onStart={restart} onMenu={() => { g.quit(); onMenu(); }} />;
    body = <AnalysisView key={st.round} st={st} me={me} names={names} onNext={level ? undefined : nextPhase} nextLabel={st.round >= st.settings.rounds ? "Yakuniy natija" : `Raund ${st.round + 1} ▶`} />;
  } else {
    body = <FinalView st={st} names={names} onMenu={() => { g.quit(); onMenu(); }} />;
  }

  return (
    <div>
      {st.phase !== "final" && (
        <div className={s.phases}>
          <span className={s.roundTag}>Raund {st.round}/{st.settings.rounds}<small>{scenarioName(st)}</small></span>
          {PHASES.map((p, i) => (
            <span key={p.id} className={`${s.phase} ${i === phaseIdx ? s.phaseOn : i < phaseIdx ? s.phaseDone : ""}`}>{p.label}</span>
          ))}
          <span className={s.note}>{st.firms.map((f, i) => `${names[i]}: ${money(f.capital)}`).join("  ·  ")}</span>
        </div>
      )}
      {bar}
      {body}
    </div>
  );
}

function scenarioName(st: GameState): string {
  return scenarioOf(st).name;
}

function PhaseBar({ text, label, onGo }: { text: string; label: string; onGo: () => void }) {
  return (
    <div className={`${s.card} ${s.cardGlow}`} style={{ marginBottom: 12, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
      <b>{text}</b>
      <button type="button" className={`${s.tb} ${s.tbGo}`} style={{ marginLeft: "auto" }} onClick={onGo}>{label}</button>
    </div>
  );
}
