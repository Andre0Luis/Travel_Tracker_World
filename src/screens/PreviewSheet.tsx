import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
import {
  ROUTE_COLORS,
  STOP_ZOOMS,
  type AspectId,
  type MapStyleId,
  type Trip,
  type TripStyle,
} from "../model/types";
import { MAP_STYLE_IDS } from "../map/styles";
import { Player } from "../components/Player";
import { Icon } from "../components/Icons";

type Tab = "map" | "color" | "speed" | "format";

export default function PreviewSheet({
  trip,
  onChange,
  onClose,
  onExport,
}: {
  trip: Trip;
  onChange: (s: TripStyle) => void;
  onClose: () => void;
  onExport: () => void;
}) {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>("map");
  const style = trip.style;
  const set = (patch: Partial<TripStyle>) => onChange({ ...style, ...patch });

  useEffect(() => {
    const on = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [onClose]);

  return (
    <div className="sheet" role="dialog" aria-label={t("preview.title")}>
      <header className="topbar">
        <button
          className="btn btn-ghost btn-icon"
          onClick={onClose}
          aria-label={t("common.close")}
        >
          <Icon name="close" />
        </button>
        <h2 className="sheet-title">{trip.title}</h2>
        <button className="btn btn-primary" onClick={onExport}>
          <Icon name="download" /> {t("preview.export")}
        </button>
      </header>
      <div
        style={{ display: "grid", gridTemplateRows: "1fr auto", minHeight: 0 }}
      >
        <Player trip={trip} />
      </div>
      <div className="controls">
        <div className="tabs" role="tablist">
          {(["map", "color", "speed", "format"] as Tab[]).map((k) => (
            <button
              key={k}
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
            >
              {t(`preview.tab.${k}`)}
            </button>
          ))}
        </div>
        {tab === "map" && (
          <div className="speed-ctl">
            <div className="chip-row">
              {MAP_STYLE_IDS.map((m: MapStyleId) => (
                <button
                  key={m}
                  className="chip"
                  aria-pressed={style.map === m}
                  onClick={() => set({ map: m })}
                >
                  {t(`preview.map.${m}`)}
                </button>
              ))}
              <button
                className="chip"
                aria-pressed={style.relief !== false}
                onClick={() => set({ relief: style.relief === false })}
              >
                <Icon name="mountain" /> {t("preview.map.relief")}
              </button>
            </div>
            <div className="zoom-row">
              <span className="field-label">{t("preview.zoom")}</span>
              <div className="chip-row">
                {STOP_ZOOMS.map((z) => (
                  <button
                    key={z}
                    className="chip"
                    aria-pressed={(style.zoom ?? "normal") === z}
                    onClick={() =>
                      set({ zoom: z === "normal" ? undefined : z })
                    }
                  >
                    {t(`preview.zoom.${z}`)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        {tab === "color" && (
          <div className="chip-row">
            {ROUTE_COLORS.map((c) => (
              <button
                key={c}
                className="swatch"
                style={{ background: c }}
                aria-pressed={style.routeColor === c}
                aria-label={c}
                onClick={() => set({ routeColor: c })}
              />
            ))}
          </div>
        )}
        {tab === "speed" && (
          <div className="speed-ctl">
            <div className="chip-row">
              {(
                [
                  [0.6, "slow"],
                  [1, "normal"],
                  [1.6, "fast"],
                ] as const
              ).map(([v, k]) => (
                <button
                  key={k}
                  className="chip"
                  aria-pressed={style.speed === v}
                  onClick={() => set({ speed: v })}
                >
                  {t(`preview.speed.${k}`)}
                </button>
              ))}
            </div>
            <label className="speed-slider">
              <span>{t("preview.speed.fine")}</span>
              <input
                type="range"
                min={0.3}
                max={3}
                step={0.05}
                value={style.speed}
                onChange={(e) =>
                  set({ speed: Math.round(Number(e.target.value) * 100) / 100 })
                }
                aria-valuetext={style.speed.toFixed(2) + "×"}
              />
              <output>{style.speed.toFixed(2).replace(/0$/, "")}×</output>
            </label>
          </div>
        )}
        {tab === "format" && (
          <div className="chip-row">
            {(
              [
                ["9:16", "story"],
                ["1:1", "square"],
              ] as [AspectId, string][]
            ).map(([v, k]) => (
              <button
                key={v}
                className="chip"
                aria-pressed={style.aspect === v}
                onClick={() => set({ aspect: v })}
              >
                {t(
                  k === "story"
                    ? "preview.format.story"
                    : "preview.format.square",
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
