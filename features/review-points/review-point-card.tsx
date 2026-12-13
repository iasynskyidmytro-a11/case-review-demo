import { useRef } from "react";
import { DecisionActions } from "@/features/review-points/decision-actions";
import { DecisionState } from "@/features/review-points/decision-state";
import { formatAmount } from "@/features/review-points/format-amount";
import { type Filter, isShownBy } from "@/features/review-points/shown-points";
import { CARD, FOCUS_RING } from "@/features/review-points/styles";
import {
  type DecisionChange,
  useDecision,
} from "@/features/review-points/use-decision";
import type { ReviewPoint } from "@/lib/api/client";

const LABEL = "text-sm text-ink-secondary";

export function ReviewPointCard({
  caseId,
  point,
  filter,
  headingRef,
  onSaved,
  onDismissed,
}: {
  caseId: string;
  point: ReviewPoint;
  filter: Filter;
  headingRef: (heading: HTMLHeadingElement | null) => void;
  onSaved: (change: DecisionChange, hadFocus: boolean) => void;
  onDismissed: () => void;
}) {
  const { title, finding, figure, suggestion } = point;
  const source = point.document;
  const card = useRef<HTMLLIElement>(null);
  const { saving, failed, save, tryAgain, dismiss } = useDecision(
    caseId,
    point.id,
    (change) => {
      onSaved(change, card.current?.contains(document.activeElement) ?? false);
    },
  );
  const decision = saving === undefined ? point.decision : saving.change;
  // Hidden, not removed: a card that is removed loses its running or failed
  // save and the note that is being written in it.
  const hidden =
    !isShownBy(filter, decision === null) &&
    saving === undefined &&
    failed === undefined;

  return (
    <li
      ref={card}
      hidden={hidden}
      className={`${CARD} @container overflow-hidden`}
    >
      <div className="grid @2xl:grid-cols-[minmax(0,1fr)_18rem] @2xl:grid-rows-[auto_1fr]">
        <div className="min-w-0 px-4 pt-4 pb-3.5 @md:px-5 @md:pt-5 @2xl:pb-0">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <h3
              ref={headingRef}
              tabIndex={-1}
              className={`min-w-0 flex-1 basis-56 break-words rounded-sm text-lg font-semibold leading-snug text-ink ${FOCUS_RING}`}
            >
              {title}
            </h3>
            <DecisionState outcome={decision?.outcome} />
          </div>
          <p className="mt-2 break-words text-ink-secondary">{finding}</p>
        </div>
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] content-start gap-x-8 gap-y-3 border-line border-y bg-surface-muted px-4 py-3.5 @md:px-5 @2xl:col-start-2 @2xl:row-span-2 @2xl:row-start-1 @2xl:gap-y-4 @2xl:border-y-0 @2xl:border-l @2xl:py-5">
          <div className="min-w-0">
            <dt className={LABEL}>{figure.label}</dt>
            <dd className="break-words text-2xl font-semibold tabular-nums text-ink">
              {formatAmount(figure.amountCents)}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className={LABEL}>Source document</dt>
            <dd className="break-words font-semibold text-ink">
              {source.name}
              {source.location === undefined ? null : (
                <span className="block font-normal text-sm text-ink-secondary">
                  {source.location}
                </span>
              )}
            </dd>
          </div>
        </dl>
        <div className="min-w-0 px-4 pt-3.5 pb-4 @md:px-5 @md:pb-5 @2xl:col-start-1 @2xl:row-start-2 @2xl:pt-4">
          <dl>
            <div>
              <dt className={LABEL}>Suggested next step</dt>
              <dd className="break-words font-semibold text-ink">
                {suggestion}
              </dd>
            </div>
            {decision?.note === undefined ? null : (
              <div className="mt-2 break-words text-sm text-ink-secondary">
                <dt className="inline font-semibold text-ink after:content-[':_']">
                  Note
                </dt>
                <dd className="inline">{decision.note}</dd>
              </div>
            )}
          </dl>
          <DecisionActions
            title={title}
            stored={point.decision}
            saving={saving}
            failed={failed}
            onSave={save}
            onTryAgain={tryAgain}
            onDismiss={() => {
              dismiss();
              onDismissed();
            }}
          />
        </div>
      </div>
    </li>
  );
}
