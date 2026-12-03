import { imageUrl } from "@/lib/image-url";
import { ITINERARY, STRINGS, type Lang } from "@/lib/i18n";
import type { MapPoint } from "@/lib/types";
import type { RefObject } from "react";
import { groupStyle, placeGroup, translatedLabel } from "./categories";
import { directionsUrl } from "./geo";
import { mapCopy } from "./copy";
import { CategoryName, Distance, PartnerTag } from "./PlaceSheet";

export function PlaceThumbnail({ point, preview = false }: { point: MapPoint; preview?: boolean }) {
  const style = groupStyle(placeGroup(point));
  return (
    <span className="map-thumbnail" style={{ backgroundColor: style.tint, color: style.color }} aria-hidden>
      <svg viewBox="0 0 24 24" className="map-icon"><path d={style.icon} /></svg>
      {point.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl(point.image, { w: 128, h: 128 })} alt="" decoding="async" loading={preview ? "eager" : "lazy"}
          onError={(event) => { event.currentTarget.hidden = true; }} />
      )}
    </span>
  );
}

export function MapPreview({ point, lang, km, fromTown, panel, heading, onClose, onOpen, onAsk }: {
  point: MapPoint; lang: Lang; km?: number; fromTown: boolean;
  panel: RefObject<HTMLElement | null>; heading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void; onOpen: () => void; onAsk: (name: string) => void;
}) {
  const style = groupStyle(placeGroup(point));
  const copy = mapCopy[lang];
  const t = STRINGS[lang];
  const custom = point.routeStop && !point.routeStop.activityId;
  return (
    <section ref={panel} className="map-preview" aria-labelledby="map-preview-name">
      <div className="map-preview-place">
        <PlaceThumbnail point={point} preview />
        <div className="min-w-0">
          <h2 id="map-preview-name" ref={heading} tabIndex={-1}>{point.name}</h2>
          <div className="map-place-meta">
            {custom ? point.routeStop?.address : <span className="font-semibold" style={{ color: style.color }}>{translatedLabel(style.labels, lang)}</span>}
            {km !== undefined && <span><Distance km={km} lang={lang} />{fromTown && ` ${copy.fromTown}`}</span>}
            {point.sponsored && <PartnerTag lang={lang} />}
          </div>
        </div>
        <button type="button" className="map-preview-close" aria-label={t.close} onClick={onClose}>
          <svg viewBox="0 0 24 24" className="map-icon" aria-hidden><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>
      </div>
      <div className="map-preview-actions">
        {custom
          ? <a href={directionsUrl(point)} target="_blank" rel="noopener noreferrer" className="map-primary">{ITINERARY[lang].directions}</a>
          : <button type="button" className="map-primary" onClick={onOpen}>{copy.card}</button>}
        <button type="button" onClick={() => onAsk(point.name)}>{t.askAbout}</button>
      </div>
    </section>
  );
}

export function MapPlaceList({ places, lang, route, distances, onSelect }: {
  places: readonly { point: MapPoint; km?: number }[]; lang: Lang; route?: boolean;
  distances?: ReadonlyMap<number, number>;
  onSelect: (id: number, keyboard: boolean) => void;
}) {
  return (
    <ul className="map-place-list">
      {places.map(({ point, km: tripKm }, index) => {
        const personalKm = distances?.get(point.id);
        const km = personalKm ?? tripKm;
        return (
          <li key={route ? `${point.id}/${index}` : point.id}>
            <button type="button" data-place-id={point.id} onClick={(event) => onSelect(point.id, event.detail === 0)}>
              {route ? <span className="map-stop-number" style={{ backgroundColor: groupStyle(placeGroup(point)).color }}>{point.routeStop?.number ?? index + 1}</span> :
                <PlaceThumbnail point={point} />}
              <span className="min-w-0 flex-1">
                <span className="map-place-name">{point.name}</span>
                <span className="map-place-meta">
                  {point.routeStop && !point.routeStop.activityId ? point.routeStop.address : <CategoryName point={point} lang={lang} />}
                  {km !== undefined && <span><Distance km={km} lang={lang} />
                    {personalKm === undefined && ` ${mapCopy[lang].fromTown}`}</span>}
                  {point.sponsored && <PartnerTag lang={lang} />}
                </span>
              </span>
              <svg viewBox="0 0 24 24" className="map-icon map-list-arrow" aria-hidden><path d="m9 6 6 6-6 6" /></svg>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
