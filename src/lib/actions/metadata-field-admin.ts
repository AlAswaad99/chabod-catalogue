"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { MetadataFieldDefinition, MetadataFieldType, SongMetadata } from "@/types/song";

const FIELD_TYPES: MetadataFieldType[] = ["text", "number", "single_select", "multi_select"];
const isSelectType = (t: MetadataFieldType) => t === "single_select" || t === "multi_select";

// Unlike createOrGetMetadataField (used while editing a song, where reusing an
// existing field is the friendly behaviour), the Fields page is the place to
// make a deliberate new field, so a name that already exists is an error.
// Next position at the end of the default fields.
async function nextDefaultOrder(supabase: Awaited<ReturnType<typeof createClient>>): Promise<number> {
  const { data } = await supabase
    .from("metadata_field_definitions")
    .select("sort_order")
    .eq("is_default", true)
    .order("sort_order", { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  return (data?.sort_order ?? 0) + 1;
}

export async function createMetadataField(input: {
  name: string;
  type: MetadataFieldType;
  options?: string[];
  /** Show on every song (a default field). */
  isDefault?: boolean;
}): Promise<{ data: MetadataFieldDefinition | null; error: string | null }> {
  const name = input.name.trim();
  if (!name) return { data: null, error: "Field name is required." };
  if (!FIELD_TYPES.includes(input.type)) return { data: null, error: "Choose a field type." };

  const options = isSelectType(input.type)
    ? [...new Set((input.options ?? []).map((o) => o.trim()).filter(Boolean))]
    : [];
  if (isSelectType(input.type) && options.length === 0) {
    return { data: null, error: "Add at least one option." };
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("metadata_field_definitions")
    .select("id")
    .ilike("name", name.replace(/[%_\\]/g, "\\$&"))
    .maybeSingle();
  if (existing) return { data: null, error: `A field named “${name}” already exists.` };

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data, error } = await supabase
    .from("metadata_field_definitions")
    .insert({
      name,
      type: input.type,
      options,
      created_by: user?.id ?? null,
      ...(input.isDefault ? { is_default: true, sort_order: await nextDefaultOrder(supabase) } : {}),
    })
    .select("*")
    .single();
  if (error) return { data: null, error: error.message };

  revalidatePath("/", "layout");
  return { data: data as unknown as MetadataFieldDefinition, error: null };
}

// Changing a type reinterprets every song's stored value, so it's only allowed
// while no song uses the field. Switching to a non-select type clears options.
export async function changeMetadataFieldType(
  id: string,
  type: MetadataFieldType,
): Promise<{ data: MetadataFieldDefinition | null; error: string | null }> {
  if (!FIELD_TYPES.includes(type)) return { data: null, error: "Choose a field type." };

  const supabase = await createClient();
  const { data: songs, error: songsErr } = await supabase.from("songs").select("metadata");
  if (songsErr) return { data: null, error: songsErr.message };

  const inUse = (songs ?? []).some((s) => {
    const value = (s.metadata as SongMetadata)[id];
    return value !== undefined && value !== null && value !== "" && !(Array.isArray(value) && value.length === 0);
  });
  if (inUse) return { data: null, error: "This field is used by songs, so its type can't change." };

  const { data: field, error: fieldErr } = await supabase
    .from("metadata_field_definitions")
    .select("options")
    .eq("id", id)
    .single();
  if (fieldErr || !field) return { data: null, error: fieldErr?.message ?? "Field not found." };

  const { data, error } = await supabase
    .from("metadata_field_definitions")
    .update({ type, options: isSelectType(type) ? (field.options as unknown as string[]) : [] })
    .eq("id", id)
    .select("*")
    .single();
  if (error) return { data: null, error: error.message };

  revalidatePath("/", "layout");
  return { data: data as unknown as MetadataFieldDefinition, error: null };
}

export async function deleteMetadataField(id: string): Promise<{ error: string | null }> {
  const supabase = await createClient();
  const { error } = await supabase.from("metadata_field_definitions").delete().eq("id", id);
  if (!error) revalidatePath("/", "layout");
  return { error: error?.message ?? null };
}

export async function renameMetadataField(id: string, name: string): Promise<{ error: string | null }> {
  const trimmed = name.trim();
  if (!trimmed) return { error: "Name is required." };
  const supabase = await createClient();
  const { error } = await supabase.from("metadata_field_definitions").update({ name: trimmed }).eq("id", id);
  if (!error) revalidatePath("/", "layout");
  return { error: error?.message ?? null };
}

// Blocked while any song uses this option (decisions.md Q9b) — the caller
// is expected to have already shown the usage count before calling this.
export async function removeFieldOption(
  id: string,
  option: string,
): Promise<{ data: MetadataFieldDefinition | null; error: string | null }> {
  const supabase = await createClient();

  const [{ data: field, error: fieldErr }, { data: songs, error: songsErr }] = await Promise.all([
    supabase.from("metadata_field_definitions").select("*").eq("id", id).single(),
    supabase.from("songs").select("id, metadata"),
  ]);
  if (fieldErr || !field) return { data: null, error: fieldErr?.message ?? "Field not found." };
  if (songsErr) return { data: null, error: songsErr.message };

  const inUse = (songs ?? []).some((s) => {
    const value = (s.metadata as SongMetadata)[id];
    return Array.isArray(value) ? value.includes(option) : value === option;
  });
  if (inUse) return { data: null, error: `"${option}" is still used by at least one song.` };

  const nextOptions = (field.options as unknown as string[]).filter((o) => o !== option);
  const { data, error } = await supabase
    .from("metadata_field_definitions")
    .update({ options: nextOptions })
    .eq("id", id)
    .select("*")
    .single();
  if (error) return { data: null, error: error.message };

  revalidatePath("/", "layout");
  return { data: data as unknown as MetadataFieldDefinition, error: null };
}

// Moves every song's value from the duplicate field onto the canonical one
// and deletes the duplicate. Canonical's existing value always wins on
// conflict (decisions.md Q9a) — the duplicate's value is simply discarded
// for any song that already had both.
export async function mergeMetadataFields(
  duplicateId: string,
  canonicalId: string,
): Promise<{ data: MetadataFieldDefinition | null; error: string | null }> {
  const supabase = await createClient();

  const [{ data: duplicate, error: dupErr }, { data: canonical, error: canErr }] = await Promise.all([
    supabase.from("metadata_field_definitions").select("*").eq("id", duplicateId).single(),
    supabase.from("metadata_field_definitions").select("*").eq("id", canonicalId).single(),
  ]);
  if (dupErr || !duplicate) return { data: null, error: dupErr?.message ?? "Duplicate field not found." };
  if (canErr || !canonical) return { data: null, error: canErr?.message ?? "Canonical field not found." };

  const canonicalOptions = canonical.options as unknown as string[];
  const duplicateOptions = duplicate.options as unknown as string[];
  let mergedCanonical = canonical;

  if ((canonical.type === "single_select" || canonical.type === "multi_select") && duplicateOptions?.length) {
    const merged: string[] = [...canonicalOptions];
    for (const opt of duplicateOptions) {
      if (!merged.some((o) => o.toLowerCase() === opt.toLowerCase())) merged.push(opt);
    }
    if (merged.length !== canonicalOptions.length) {
      const { data, error } = await supabase
        .from("metadata_field_definitions")
        .update({ options: merged })
        .eq("id", canonicalId)
        .select("*")
        .single();
      if (error) return { data: null, error: error.message };
      mergedCanonical = data;
    }
  }

  const { data: songs, error: songsErr } = await supabase.from("songs").select("id, metadata");
  if (songsErr) return { data: null, error: songsErr.message };

  for (const song of songs ?? []) {
    const metadata = song.metadata as SongMetadata;
    if (!(duplicateId in metadata)) continue;

    const next: SongMetadata = { ...metadata };
    if (!(canonicalId in next)) {
      next[canonicalId] = next[duplicateId];
    }
    delete next[duplicateId];

    const { error } = await supabase.from("songs").update({ metadata: next }).eq("id", song.id);
    if (error) return { data: null, error: error.message };
  }

  const { error: deleteErr } = await supabase.from("metadata_field_definitions").delete().eq("id", duplicateId);
  if (deleteErr) return { data: null, error: deleteErr.message };

  revalidatePath("/", "layout");
  return { data: mergedCanonical as unknown as MetadataFieldDefinition, error: null };
}

// ── Default fields ────────────────────────────────────────────────────────
// A default field shows with its input on every add/edit song form. Order
// among defaults is `sort_order`; it's renumbered 1..n on every change so it
// never drifts. Both actions return the new (id, is_default, sort_order) of
// every field so the page can update in one go.

type DefaultFlag = { id: string; is_default: boolean; sort_order: number | null };

async function renumberDefaults(
  supabase: Awaited<ReturnType<typeof createClient>>,
  orderedIds: string[],
): Promise<{ data: DefaultFlag[] | null; error: string | null }> {
  for (let i = 0; i < orderedIds.length; i++) {
    const { error } = await supabase
      .from("metadata_field_definitions")
      .update({ is_default: true, sort_order: i + 1 })
      .eq("id", orderedIds[i]);
    if (error) return { data: null, error: error.message };
  }
  const { data, error } = await supabase.from("metadata_field_definitions").select("id, is_default, sort_order");
  if (error) return { data: null, error: error.message };
  revalidatePath("/", "layout");
  return { data: (data ?? []) as DefaultFlag[], error: null };
}

async function currentDefaultIds(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data, error } = await supabase
    .from("metadata_field_definitions")
    .select("id, name, sort_order")
    .eq("is_default", true);
  if (error) return { ids: null, error: error.message };
  const ids = (data ?? [])
    .sort((a, b) => (a.sort_order ?? 1e9) - (b.sort_order ?? 1e9) || a.name.localeCompare(b.name))
    .map((r) => r.id);
  return { ids, error: null };
}

export async function setFieldDefault(
  id: string,
  isDefault: boolean,
): Promise<{ data: DefaultFlag[] | null; error: string | null }> {
  const supabase = await createClient();
  const { ids, error } = await currentDefaultIds(supabase);
  if (error || !ids) return { data: null, error: error ?? "Couldn't read fields." };

  if (!isDefault) {
    const { error: offErr } = await supabase
      .from("metadata_field_definitions")
      .update({ is_default: false, sort_order: null })
      .eq("id", id);
    if (offErr) return { data: null, error: offErr.message };
    return renumberDefaults(
      supabase,
      ids.filter((x) => x !== id),
    );
  }
  return renumberDefaults(supabase, ids.includes(id) ? ids : [...ids, id]);
}

export async function moveDefaultField(
  id: string,
  direction: -1 | 1,
): Promise<{ data: DefaultFlag[] | null; error: string | null }> {
  const supabase = await createClient();
  const { ids, error } = await currentDefaultIds(supabase);
  if (error || !ids) return { data: null, error: error ?? "Couldn't read fields." };
  const i = ids.indexOf(id);
  const j = i + direction;
  if (i === -1 || j < 0 || j >= ids.length) return renumberDefaults(supabase, ids);
  const next = [...ids];
  [next[i], next[j]] = [next[j], next[i]];
  return renumberDefaults(supabase, next);
}
