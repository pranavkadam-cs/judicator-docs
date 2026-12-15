import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useActor } from "@/components/dms/actor";
import { inductAsset } from "@/lib/dms.functions";
import { ROLE_PROFILE, type AssetCategory } from "@/lib/dms-types";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/dms/shell";
import { EmptyState, Label, Panel, StatusTag, formatDate, useRefreshSnapshot, useSnapshot } from "@/components/dms/primitives";

export const Route = createFileRoute("/assets")({
  head: () => ({ meta: [
    { title: "Police assets — Vigil.OS" },
    { name: "description", content: "Monitor police assets, assignments, maintenance and lifecycle history." },
    { property: "og:title", content: "Police assets — Vigil.OS" },
    { property: "og:description", content: "Lifecycle monitoring for operational police assets." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AssetsPage,
});

function AssetsPage() {
  const { data, isPending } = useSnapshot();
  const { actor } = useActor();
  const refresh = useRefreshSnapshot();
  const register = useServerFn(inductAsset);
  const mutation = useMutation({
    mutationFn: async (form: HTMLFormElement) => {
      if (!actor) throw new Error("Sign in to register an asset.");
      const fields = new FormData(form);
      const value = (name: string) => String(fields.get(name) ?? "").trim();
      await register({ data: { actor, name: value("name"), tag: value("tag"), serial: value("serial"),
        station: value("station"), category: value("category") as AssetCategory } });
      form.reset();
    },
    onSuccess: async () => { toast.success("Asset registered."); await refresh(); },
    onError: (error: Error) => toast.error(error.message),
  });
  return (
    <AppShell title="Police assets" subtitle="Lifecycle registry">
      {actor && ROLE_PROFILE[actor.role].canManageAssets && (
        <Panel className="mb-4 p-4">
          <h2 className="mb-3 font-semibold">Register an asset</h2>
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={event => {
            event.preventDefault();
            mutation.mutate(event.currentTarget);
          }}>
            {(["name", "tag", "serial", "station"] as const).map(field => (
              <label key={field} className="grid gap-1 text-sm capitalize">{field}
                <input name={field} required minLength={2} className="rounded border bg-background p-2"/>
              </label>
            ))}
            <label className="grid gap-1 text-sm">Category
              <select name="category" className="rounded border bg-background p-2">
                {["DEVICE", "VEHICLE", "RADIO", "FORENSIC KIT", "WEAPON"].map(c => <option key={c}>{c}</option>)}
              </select>
            </label>
            <button disabled={mutation.isPending} className="self-end rounded bg-primary p-2 text-primary-foreground">Register asset</button>
          </form>
        </Panel>
      )}
      {isPending ? <EmptyState title="Loading assets" body="Reading lifecycle records…" /> : (
        <div className="grid gap-3 lg:grid-cols-2">
          {data?.assets.map((asset) => (
            <Panel key={asset.id} className="p-4">
              <div className="flex items-center justify-between gap-3"><span className="font-mono text-xs font-bold text-primary">{asset.tag}</span><StatusTag value={asset.status} /></div>
              <h2 className="mt-2 text-base font-bold text-foreground">{asset.name}</h2>
              <p className="text-xs text-muted-foreground">{asset.category} · Serial {asset.serial}</p>
              <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-3 text-xs">
                <div><Label>Station</Label><dd className="mt-1">{asset.station}</dd></div>
                <div><Label>Custodian</Label><dd className="mt-1">{asset.assignedTo || "Unassigned"}</dd></div>
                <div><Label>Acquired</Label><dd className="mt-1">{formatDate(asset.acquiredAt)}</dd></div>
                <div><Label>Last service</Label><dd className="mt-1">{formatDate(asset.lastServiceAt)}</dd></div>
              </dl>
            </Panel>
          ))}
          {!data?.assets.length ? <EmptyState title="No assets registered" body="The lifecycle registry is empty." /> : null}
        </div>
      )}
    </AppShell>
  );
}
