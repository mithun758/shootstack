import * as React from "react";
import { SHOOT_TYPES, SHOOT_TYPE_LABEL } from "@/lib/validation/creator";
import { CATEGORIES } from "@/lib/domain/requirements";

const CAT_LABEL: Record<string, string> = { CAMERA: "Camera", LENS: "Lenses", LIGHTING: "Lighting", GIMBAL: "Gimbal", AUDIO: "Audio" };
type Comp = React.ComponentType<Record<string, unknown>>;

/** The structured requirements, as plain named fields so the same markup serves the brief step and the "Change" editor. */
export function requirementsFields({ Input, Select, values = {} }: { Input: unknown; Select: unknown; values?: Record<string, string | undefined> }) {
  const I = Input as Comp, S = Select as Comp;
  return (
    <>
      <S label="Shoot type" name="shootType" defaultValue={values.shootType ?? ""}>
        <option value="">Not sure · read it from the brief</option>
        {SHOOT_TYPES.map((t) => <option key={t} value={t}>{SHOOT_TYPE_LABEL[t]}</option>)}
      </S>
      <div className="grid grid-cols-2 gap-4">
        <I label="Pickup date" name="pickup" type="date" defaultValue={values.pickup} />
        <I label="Return date" name="return" type="date" defaultValue={values.return} />
      </div>
      <I label="Or number of days" name="days" type="number" min={1} max={30} inputMode="numeric" defaultValue={values.days} hint="Used when you have not picked dates yet" />
      <div className="grid grid-cols-2 gap-4">
        <I label="City or area" name="city" placeholder="Indiranagar" defaultValue={values.city} />
        <S label="Studio or outdoor" name="setting" defaultValue={values.setting ?? ""}><option value="">Either</option><option value="studio">Studio</option><option value="outdoor">Outdoor</option></S>
      </div>
      <fieldset>
        <legend className="mono mb-2 text-fg-muted">Gear you need</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {CATEGORIES.map((c) => <label key={c} className="mono flex min-h-11 items-center gap-2"><input type="checkbox" name="categories" value={c} />{CAT_LABEL[c]}</label>)}
        </div>
        <div className="mt-3"><I label="Or say it in words" name="itemsText" placeholder="two lights and a gimbal" defaultValue={values.itemsText} hint="What you ask for here always stays in your kit" /></div>
      </fieldset>
      <div className="grid grid-cols-2 gap-4">
        <I label="Budget cap for rental (₹)" name="budget" inputMode="numeric" placeholder="No cap" defaultValue={values.budget} />
        <I label="Crew size" name="crew" type="number" min={1} max={30} inputMode="numeric" defaultValue={values.crew} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <S label="Deliverables" name="deliverableKind" defaultValue={values.deliverableKind ?? ""}><option value="">Not sure</option><option value="photo">Photo</option><option value="video">Video</option><option value="both">Both</option></S>
        <S label="Resolution" name="resolution" defaultValue={values.resolution ?? ""}><option value="">Not sure</option><option value="1080p">1080p</option><option value="4K">4K</option><option value="6K">6K</option><option value="8K">8K</option></S>
      </div>
    </>
  );
}

export type FieldGroup = "shootType" | "dates" | "days" | "city" | "items" | "budget" | "crew" | "deliverables";
/** One requirement's own field(s), for the "Change" editor next to a row. */
export function requirementGroup(group: FieldGroup, { Input, Select }: { Input: unknown; Select: unknown }, values: Record<string, string | undefined> = {}) {
  const I = Input as Comp, S = Select as Comp;
  switch (group) {
    case "shootType": return <S label="Shoot type" name="shootType" defaultValue={values.shootType ?? ""}>{SHOOT_TYPES.map((t) => <option key={t} value={t}>{SHOOT_TYPE_LABEL[t]}</option>)}</S>;
    case "dates": return <div className="grid grid-cols-2 gap-4"><I label="Pickup date" name="pickup" type="date" defaultValue={values.pickup} /><I label="Return date" name="return" type="date" defaultValue={values.return} /></div>;
    case "days": return <I label="Number of days" name="days" type="number" min={1} max={30} inputMode="numeric" defaultValue={values.days} />;
    case "city": return <div className="grid grid-cols-2 gap-4"><I label="City or area" name="city" defaultValue={values.city} /><S label="Studio or outdoor" name="setting" defaultValue={values.setting ?? ""}><option value="">Either</option><option value="studio">Studio</option><option value="outdoor">Outdoor</option></S></div>;
    case "items": return <div><div className="flex flex-wrap gap-x-5 gap-y-2">{CATEGORIES.map((c) => <label key={c} className="mono flex min-h-11 items-center gap-2"><input type="checkbox" name="categories" value={c} />{CAT_LABEL[c]}</label>)}</div><div className="mt-3"><I label="Or say it in words" name="itemsText" placeholder="two lights and a gimbal" /></div></div>;
    case "budget": return <I label="Budget cap for rental (₹), empty for no cap" name="budget" inputMode="numeric" defaultValue={values.budget} />;
    case "crew": return <I label="Crew size" name="crew" type="number" min={1} max={30} inputMode="numeric" defaultValue={values.crew} />;
    case "deliverables": return <div className="grid grid-cols-2 gap-4"><S label="Deliverables" name="deliverableKind" defaultValue={values.deliverableKind ?? ""}><option value="photo">Photo</option><option value="video">Video</option><option value="both">Both</option></S><S label="Resolution" name="resolution" defaultValue={values.resolution ?? ""}><option value="">Not sure</option><option value="1080p">1080p</option><option value="4K">4K</option><option value="6K">6K</option><option value="8K">8K</option></S></div>;
  }
}
