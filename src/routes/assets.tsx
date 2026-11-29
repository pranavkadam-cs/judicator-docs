import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useActor } from "@/components/dms/actor";
import {
  ASSET_TRANSITIONS,
  ROLE_PROFILE,
  type Asset,
  type AssetCategory,
  type AssetStatus,
} from "@/lib/dms-types";
import { inductAsset, moveAssetStage } from "@/lib/dms.functions";
import { toast } from "sonner";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/dms/shell";
import {
  EmptyState,
  Label,
  Panel,
  StatusTag,
  formatDate,
  useRefreshSnapshot,
  useSnapshot,
} from "@/components/dms/primitives";

export const Route = createFileRoute("/assets")({
  head: () => ({
    meta: [
      { title: "Police assets — Vigil.OS" },
      {
        name: "description",
        content: "Monitor police assets, assignments, maintenance and lifecycle history.",
      },
      { property: "og:title", content: "Police assets — Vigil.OS" },
      {
        property: "og:description",
        content: "Lifecycle monitoring for operational police assets.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AssetsPage,
});

function AssetsPage() {
  const { data, isPending, error } = useSnapshot();
  const { actor } = useActor();
  const canManage = actor && ROLE_PROFILE[actor.role].canManageAssets;
  const refresh = useRefreshSnapshot();
  const register = useServerFn(inductAsset);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!actor || busy) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const field = (key: string) => String(values.get(key) ?? "").trim();
    setBusy(true);
    try {
      await register({
        data: {
          actor,
          name: field("name"),
          tag: field("tag"),
          serial: field("serial"),
          station: field("station"),
          category: field("category") as AssetCategory,
        },
      });
      form.reset();
      await refresh();
      toast.success("Asset registered");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <AppShell title="Police assets" subtitle="Lifecycle registry">
      {canManage && (
        <details className="mb-4 rounded border border-border p-4">
          <summary className="cursor-pointer font-semibold">Register an asset</summary>
          <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-3">
            {["name", "tag", "serial", "station"].map((key) => (
              <label key={key} className="capitalize">
                {key}
                <input className={fieldStyle} name={key} required minLength={2} />
              </label>
            ))}
            <label>
              Category
              <select className={fieldStyle} name="category">
                {["VEHICLE", "DEVICE", "RADIO", "FORENSIC KIT", "WEAPON"].map((category) => (
                  <option key={category}>{category}</option>
                ))}
              </select>
            </label>
            <button className={buttonStyle} disabled={busy}>
              Register asset
            </button>
          </form>
        </details>
      )}
      {error ? (
        <EmptyState title="Unable to load assets" body={error.message} />
      ) : isPending ? (
        <EmptyState title="Loading assets" body="Reading lifecycle records…" />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {data?.assets.map((asset) => (
            <Panel key={asset.id} className="p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-xs font-bold text-primary">{asset.tag}</span>
                <StatusTag value={asset.status} />
              </div>
              <h2 className="mt-2 text-base font-bold text-foreground">{asset.name}</h2>
              <p className="text-xs text-muted-foreground">
                {asset.category} · Serial {asset.serial}
              </p>
              <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-3 text-xs">
                <div>
                  <Label>Station</Label>
                  <dd className="mt-1">{asset.station}</dd>
                </div>
                <div>
                  <Label>Custodian</Label>
                  <dd className="mt-1">{asset.assignedTo || "Unassigned"}</dd>
                </div>
                <div>
                  <Label>Acquired</Label>
                  <dd className="mt-1">{formatDate(asset.acquiredAt)}</dd>
                </div>
                <div>
                  <Label>Last service</Label>
                  <dd className="mt-1">{formatDate(asset.lastServiceAt)}</dd>
                </div>
              </dl>
              <details className="mt-4">
                <summary className="cursor-pointer">Lifecycle history</summary>
                <ol className="mt-2 space-y-2 text-sm">
                  {[...asset.events].reverse().map((event, index) => (
                    <li key={index}>
                      <strong>{event.action}</strong> · {formatDate(event.at)} · {event.actor}
                      <div>{event.note}</div>
                    </li>
                  ))}
                </ol>
              </details>
              {canManage && ASSET_TRANSITIONS[asset.status].length > 0 && (
                <AssetUpdate key={asset.status} asset={asset} />
              )}
            </Panel>
          ))}
          {!data?.assets.length ? (
            <EmptyState title="No assets registered" body="The lifecycle registry is empty." />
          ) : null}
        </div>
      )}
    </AppShell>
  );
}

const fieldStyle = "block w-full rounded border border-border bg-background px-2 py-1.5";
const buttonStyle =
  "self-end rounded bg-primary px-3 py-2 text-primary-foreground disabled:opacity-50";

function AssetUpdate({ asset }: { asset: Asset }) {
  const { actor } = useActor();
  const move = useServerFn(moveAssetStage);
  const refresh = useRefreshSnapshot();
  const options = ASSET_TRANSITIONS[asset.status];
  const [status, setStatus] = useState<AssetStatus>(options[0]!);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!actor || busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    try {
      await move({
        data: {
          actor,
          assetId: asset.id,
          status,
          note: String(fields.get("note") ?? "").trim(),
          assignedTo: String(fields.get("custodian") ?? "").trim(),
        },
      });
      await refresh();
      toast.success("Lifecycle updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="mt-3">
      <summary className="cursor-pointer">Update lifecycle</summary>
      <form onSubmit={submit} className="mt-2 grid gap-2 text-sm">
        <label>
          Next status
          <select
            className={fieldStyle}
            value={status}
            onChange={(e) => setStatus(e.target.value as AssetStatus)}
          >
            {options.map((next) => (
              <option key={next}>{next}</option>
            ))}
          </select>
        </label>
        {status === "ISSUED" && (
          <label>
            Receiving custodian
            <input className={fieldStyle} name="custodian" required />
          </label>
        )}
        <label>
          Event note
          <input className={fieldStyle} name="note" />
        </label>
        <button className={buttonStyle} disabled={busy}>
          Save update
        </button>
      </form>
    </details>
  );
}
