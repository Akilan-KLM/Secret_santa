"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useKeys } from "@/components/KeyProvider";
import { PinGate } from "@/components/PinGate";
import { ItemCard } from "@/components/ItemCard";
import { ItemForm } from "@/components/ItemForm";
import { ProfileEditor } from "@/components/ProfileEditor";
import { BudgetBadge, Notice, PageTitle, PRIORITY_META, Spinner } from "@/components/ui";
import { useMe } from "@/lib/client/useMe";
import { deleteItem, loadMyWishlist, saveItem, saveProfile, type MyItem, type Owner } from "@/lib/client/wishlist";
import { MAX_ITEMS, type Profile } from "@/lib/validators";

export default function WishlistPage() {
  const { me, error } = useMe();
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!me) return <Spinner />;
  const p = me.participant;
  if (!p) return <Notice tone="error">Open the invite link from WhatsApp and pick your name first.</Notice>;
  if (!p.hasKeys || !p.publicKey) {
    return (
      <Notice>
        Set your Secret PIN first.{" "}
        <Link href="/setup-pin" className="font-semibold underline">
          Set PIN →
        </Link>
      </Notice>
    );
  }
  const owner: Owner = { publicKey: p.publicKey, mailboxPublicKey: p.mailboxPublicKey, mailboxVersion: p.mailboxVersion };
  return (
    <>
      <PageTitle
        kicker="Dear Santa…"
        title="My wishlist"
        sub={
          <span className="flex flex-wrap items-center gap-2">
            <BudgetBadge min={me.game.budgetMin} max={me.game.budgetMax} currency={me.game.currency} />
            <span className="text-sm">Only your Santa can see this.</span>
          </span>
        }
      />
      <PinGate reason="Unlock to see and edit your wishlist.">
        <Editor owner={owner} budgetMax={me.game.budgetMax} currency={me.game.currency} />
      </PinGate>
    </>
  );
}

function Editor({ owner, budgetMax, currency }: { owner: Owner; budgetMax: number; currency: string }) {
  const { privateKey } = useKeys();
  const [items, setItems] = useState<MyItem[] | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [editing, setEditing] = useState<MyItem | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!privateKey) return;
    try {
      const r = await loadMyWishlist(privateKey, owner);
      setItems((old) => {
        old?.forEach((i) => i.photoUrl && URL.revokeObjectURL(i.photoUrl));
        return r.items;
      });
      setProfile(r.profile);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't open your wishlist");
    }
  }, [privateKey, owner.publicKey, owner.mailboxPublicKey, owner.mailboxVersion]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load once the key is unlocked
    load();
  }, [load]);

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!items || !profile) return <Spinner label="Unwrapping your wishlist…" />;

  const sorted = [...items].sort((a, b) => PRIORITY_META[a.data.priority].rank - PRIORITY_META[b.data.priority].rank);

  return (
    <div className="space-y-6">
      {editing ? (
        <ItemForm
          initial={editing === "new" ? null : editing.data}
          hasPhoto={editing !== "new" && !!editing.image_path}
          budgetMax={budgetMax}
          onCancel={() => setEditing(null)}
          onSave={async (data, photo) => {
            await saveItem(owner, data, editing === "new" ? null : editing, photo);
            setEditing(null);
            await load();
          }}
        />
      ) : (
        <button className="btn btn-primary w-full" disabled={items.length >= MAX_ITEMS} onClick={() => setEditing("new")}>
          ＋ Add a gift {items.length >= MAX_ITEMS && `(max ${MAX_ITEMS})`}
        </button>
      )}

      {sorted.length === 0 && !editing && (
        <div className="card p-8 text-center">
          <p className="text-5xl">🎄</p>
          <p className="mt-2 font-bold text-santa-ink">Your wishlist is empty</p>
          <p className="text-sm text-ink-soft">Add a few gifts, or switch on “Surprise me” below.</p>
        </div>
      )}

      <div className="space-y-3">
        {sorted.map((it) => (
          <ItemCard
            key={it.id}
            data={it.data}
            photoUrl={it.photoUrl}
            budgetMax={budgetMax}
            currency={currency}
            actions={
              <>
                <button className="chip" onClick={() => setEditing(it)}>
                  ✏️ Edit
                </button>
                <button
                  className="chip"
                  onClick={async () => {
                    if (!confirm(`Remove “${it.data.title}”?`)) return;
                    await deleteItem(it.id);
                    await load();
                  }}
                >
                  🗑️ Remove
                </button>
              </>
            }
          />
        ))}
      </div>

      <ProfileEditor
        initial={profile}
        onSave={async (p) => {
          await saveProfile(p, owner);
          setProfile(p);
        }}
      />
    </div>
  );
}
