"use client";

import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { PlayerPhoto } from "@/components/player-photo";
import { getFormationSlotLabel, getFormationSlots, sortFormationSlotsForDisplay } from "@/lib/league/state";
import type { DefensiveFormation, DefensivePositionGroup, NflPlayer, RosterEntry } from "@/lib/league/types";

type FormationVisualProps = {
  formation: DefensiveFormation;
  roster: RosterEntry[];
  onChange: (formation: DefensiveFormation) => void;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  rosterHref?: string;
};

type VisualSlot = ReturnType<typeof getFormationSlots>[number] & { x: number; y: number };

type FormationOption = { value: DefensiveFormation; label: string };

const FORMATION_OPTIONS: FormationOption[] = [
  { value: "3-4", label: "3–4 Base" },
  { value: "4-3", label: "4–3 Base" },
  { value: "4-4", label: "4–4 Stack" },
  { value: "tampa-2", label: "Tampa 2" },
  { value: "nickel", label: "Nickel (4–2–5)" },
  { value: "dime", label: "Dime (4–1–6)" },
];

function fieldCoordinate(id: string, group: DefensivePositionGroup, cornerbackCount: number) {
  if (group === "DL") {
    if (id === "NT") return { x: 50, y: 81 };
    if (id.startsWith("DE")) return { x: id.endsWith("1") ? 25 : 75, y: 81 };
    if (id.startsWith("DT")) return { x: id.endsWith("1") ? 42 : 58, y: 81 };
    return { x: 50, y: 81 };
  }

  if (group === "LB") {
    if (id === "MLB") return { x: 50, y: 50 };
    if (id.startsWith("OLB")) return { x: id.endsWith("1") ? 30 : 70, y: 65 };
    if (id.startsWith("ILB")) return { x: id.endsWith("1") ? 46 : 54, y: 50 };
    return { x: id.endsWith("1") ? 46 : 54, y: 50 };
  }

  if (id === "NICKEL") return { x: 75, y: 45 };
  if (id.startsWith("CB")) {
    const cornerbackIndex = Math.max(0, Number(id.match(/\d+$/)?.[0] ?? "1") - 1);
    const xPositions = cornerbackCount <= 2 ? [10, 90] : cornerbackCount === 3 ? [10, 90, 75] : [10, 90, 27, 73];
    return { x: xPositions[cornerbackIndex] ?? 50, y: 45 };
  }
  if (id === "FS") return { x: 40, y: 17 };
  if (id === "SS") return { x: 60, y: 17 };
  return { x: 50, y: 20 };
}

function Avatar({ compact = false }: { compact?: boolean }) {
  return (
    <span className={"avatar " + (compact ? "avatar--compact" : "")} aria-hidden="true">
      <span className="avatar__head" />
      <span className="avatar__body" />
    </span>
  );
}

function displayValue(value: string | number | null | undefined) {
  return value === null || value === undefined || value === "" ? "—" : value;
}

function groupLabel(group: DefensivePositionGroup) {
  if (group === "DL") return "Defensive line";
  if (group === "LB") return "Linebackers";
  return "Secondary";
}

function PlayerBioSheet({
  player,
  slot,
  onClose,
  rosterHref,
}: {
  player: NflPlayer;
  slot: VisualSlot;
  onClose: () => void;
  rosterHref?: string;
}) {
  const [dragStart, setDragStart] = useState<number | null>(null);
  const [dragOffset, setDragOffset] = useState(0);
  const [closing, setClosing] = useState(false);
  const hasPhoto = Boolean(player.headshot || player.headshotWithBackground || player.headshotNoBackground);
  const tackles = (player.stats?.soloTackles ?? 0) + (player.stats?.assistedTackles ?? 0);

  const finishDrag = () => {
    if (dragOffset > 90) {
      setClosing(true);
      window.setTimeout(onClose, 220);
    } else {
      setDragOffset(0);
    }
    setDragStart(null);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    document.body.classList.add("bio-sheet-open");
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.classList.remove("bio-sheet-open");
    };
  }, [onClose]);

  return (
    <div className="bio-backdrop" onClick={onClose}>
      <section
        className="player-bio-sheet"
        style={{
          transform: closing ? "translateY(100%)" : dragOffset > 0 ? "translateY(" + dragOffset + "px)" : undefined,
          transition: dragStart !== null ? "none" : undefined,
        }}
        role="dialog"
        aria-modal="true"
        aria-label={player.name + " player bio"}
        onClick={(event) => event.stopPropagation()}
      >
        <button
          className="bio-sheet-grab-area"
          type="button"
          aria-label="Drag down to close player bio"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            setDragStart(event.clientY);
          }}
          onPointerMove={(event) => {
            if (dragStart !== null) setDragOffset(Math.max(0, event.clientY - dragStart));
          }}
          onPointerUp={finishDrag}
          onPointerCancel={() => {
            setDragStart(null);
            setDragOffset(0);
          }}
        >
          <span className="bio-sheet-handle" aria-hidden="true" />
        </button>
        <div className="bio-sheet-scroll">
          <header className="bio-hero">
            <div className="bio-player-image">
              {hasPhoto ? <PlayerPhoto player={player} large variant="preferred" /> : <Avatar />}
            </div>
            <p className="bio-eyebrow">CURRENT ROSTER PROFILE <span>•</span> SPORTSDATAIO PLAYER DATA</p>
            <h2>{player.name}</h2>
            <div className="bio-meta">
              <span>#{displayValue(player.number)}</span>
              <span>{player.position} · {groupLabel(slot.group)}</span>
              <span>{player.team}</span>
            </div>
          </header>
          <div className="bio-content">
            <div className="bio-season-heading">
              <div><span className="panel-kicker">SEASON TO DATE</span><h3>Current season</h3></div>
              <span className="sample-badge">PLAYER PROFILE</span>
            </div>
            <div className="bio-stat-grid">
              <div><strong>{displayValue(tackles)}</strong><span>Tackles</span></div>
              <div><strong>{displayValue(player.stats?.sacks)}</strong><span>Sacks</span></div>
              <div><strong>{displayValue(player.stats?.interceptions)}</strong><span>INT</span></div>
            </div>
            <div className="bio-detail-card">
              <h3>Player details</h3>
              <dl>
                <div><dt>Age</dt><dd>{displayValue(player.age)}</dd></div>
                <div><dt>Height</dt><dd>{displayValue(player.height)}</dd></div>
                <div><dt>Weight</dt><dd>{displayValue(player.weight)}</dd></div>
                <div><dt>College</dt><dd>{displayValue(player.college)}</dd></div>
                <div><dt>Pass breakups</dt><dd>{displayValue(player.stats?.passesDefended)}</dd></div>
                <div><dt>Forced fumbles</dt><dd>{displayValue(player.stats?.forcedFumbles)}</dd></div>
                <div><dt>Roster slot</dt><dd>{getFormationSlotLabel(slot.id)}</dd></div>
                <div><dt>Injury status</dt><dd>{displayValue(player.injuryStatus)}</dd></div>
              </dl>
            </div>
            {rosterHref && <a className="bio-roster-link" href={rosterHref}>Open full roster <span aria-hidden="true">↗</span></a>}
          </div>
        </div>
      </section>
    </div>
  );
}

export default function MyTeamFormationVisual({
  formation,
  roster,
  onChange,
  primaryColor,
  secondaryColor,
  accentColor,
  rosterHref,
}: FormationVisualProps) {
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [bioSelection, setBioSelection] = useState<{ player: NflPlayer; slot: VisualSlot } | null>(null);
  const slots = useMemo(() => {
    const formationSlots = getFormationSlots(formation);
    const cornerbackCount = formationSlots.filter((slot) => slot.id.startsWith("CB")).length;
    return sortFormationSlotsForDisplay(formationSlots.map((slot) => ({
      ...slot,
      ...fieldCoordinate(slot.id, slot.group, cornerbackCount),
    })));
  }, [formation]);
  const rosterBySlot = useMemo(
    () => new Map(roster.filter((entry) => entry.slot).map((entry) => [entry.slot as string, entry.player])),
    [roster],
  );
  const selectedFormation = FORMATION_OPTIONS.find((option) => option.value === formation) ?? FORMATION_OPTIONS[1];
  const style = {
    "--field-color": primaryColor,
    "--ink-color": secondaryColor,
    "--accent-color": accentColor,
  } as CSSProperties;

  return (
    <section className="formation-graphic team-formation-visual" style={style} aria-label="Defensive formation visual">
      <div className="formation-tool">
        <div className="control-bar">
          <div className="formation-control">
            <label htmlFor="team-defensive-formation">Defensive formation</label>
            <div className="select-wrap">
              <select id="team-defensive-formation" value={formation} onChange={(event) => onChange(event.target.value as DefensiveFormation)}>
                {FORMATION_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </div>
          </div>
          <div className="scheme-pills" aria-label="Quick formation selection">
            {FORMATION_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={formation === option.value ? "selected" : ""}
                aria-pressed={formation === option.value}
                onClick={() => onChange(option.value)}
              >
                {option.value}
              </button>
            ))}
          </div>
        </div>
        <section className="field-card" aria-label={selectedFormation.label + " formation visual"}>
          <div className="field-card__meta"><span>DEFENSE / {selectedFormation.label.toUpperCase()}</span></div>
          <div className="field" data-formation={formation}>
            <div className="field-vignette" />
            <svg className="field-markings" viewBox="0 0 100 1000" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <filter id="team-field-chalk-texture" x="-10%" y="-10%" width="120%" height="120%">
                  <feTurbulence type="fractalNoise" baseFrequency="0.6" numOctaves="2" seed="12" result="grain" />
                  <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .18 .18 .18 0 .5" result="grain-alpha" />
                  <feComposite in="SourceGraphic" in2="grain-alpha" operator="in" result="chalk" />
                  <feDisplacementMap in="chalk" in2="grain" scale="0.7" xChannelSelector="R" yChannelSelector="G" />
                </filter>
              </defs>
              <g className="field-markings__out"><line x1="1" y1="0" x2="1" y2="1000" /><line x1="99" y1="0" x2="99" y2="1000" /></g>
              <g className="field-markings__sideline"><line x1="6" y1="0" x2="6" y2="1000" /><line x1="94" y1="0" x2="94" y2="1000" /></g>
              <g className="field-markings__yard">{[1000 / 6, 1000 / 2, 5000 / 6].map((y) => <line key={y} x1="1" y1={y} x2="99" y2={y} />)}</g>
              <g className="field-markings__individual-yard">
                {[0.5, 1.5, 3.5, 4.5, 5.5, 6.5, 8.5, 9.5, 10.5, 11.5, 13.5, 14.5].map((yard) => (
                  <g key={yard}><line x1="1" y1={(yard * 1000) / 15} x2="7.5" y2={(yard * 1000) / 15} /><line x1="92.5" y1={(yard * 1000) / 15} x2="99" y2={(yard * 1000) / 15} /></g>
                ))}
              </g>
              <g className="field-markings__hash">
                {[1, 2, 3, 4, 6, 7, 8, 9, 11, 12, 13, 14].map((yard) => {
                  const y = (yard * 1000) / 15;
                  return <g key={yard}><line x1="6.5" y1={y} x2="9.5" y2={y} /><line x1="38" y1={y} x2="42" y2={y} /><line x1="58" y1={y} x2="62" y2={y} /><line x1="90.5" y1={y} x2="93.5" y2={y} /></g>;
                })}
              </g>
            </svg>
            <div className="yard-line line-40" />
            <div className="yard-line line-35" />
            <div className="yard-line line-30" />
            <div className="hashes hash-left" />
            <div className="hashes hash-right" />
            <div className="hashes hash-side-left" />
            <div className="hashes hash-side-right" />
            <div className="line-of-scrimmage" />
            {slots.map((slot) => {
              const player = rosterBySlot.get(slot.id);
              const label = getFormationSlotLabel(slot.id);
              const hasPhoto = Boolean(player?.headshot || player?.headshotWithBackground || player?.headshotNoBackground);
              return (
                <button
                  key={slot.id}
                  type="button"
                  className={"player-marker " + (selectedSlot === slot.id ? "is-selected" : "")}
                  style={{ left: slot.x + "%", top: slot.y + "%" }}
                  onClick={() => {
                    setSelectedSlot(slot.id);
                    if (player) setBioSelection({ player, slot });
                  }}
                  aria-label={player ? "Open " + player.name + " player bio from " + label : "Empty " + label + " roster slot"}
                  aria-pressed={selectedSlot === slot.id}
                  data-slot-id={slot.id}
                  data-position={label}
                  data-group={slot.group}
                >
                  <span className="marker-glow" />
                  <span className="player-portrait">{player && hasPhoto ? <PlayerPhoto player={player} /> : <Avatar compact />}</span>
                  <strong>{label}</strong>
                  <small>{player?.name ?? "Empty"}</small>
                </button>
              );
            })}
          </div>
        </section>
      </div>
      {bioSelection && <PlayerBioSheet player={bioSelection.player} slot={bioSelection.slot} onClose={() => setBioSelection(null)} rosterHref={rosterHref} />}
    </section>
  );
}
