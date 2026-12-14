import { useEffect, useRef, useState } from "react";
import { useAccount } from "wagmi";
import { useServerFn } from "@tanstack/react-start";
import {
  Link2,
  Loader2,
  CheckCircle2,
  ExternalLink,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useNotarize } from "./useNotarize";
import { useVerifyOnChain } from "./useVerifyOnChain";
import { WalletButton } from "./WalletButton";
import { etherscanTx, etherscanAddress, CONTRACT_ADDRESS, isConfigured } from "./config";
import { verifyOnSepoliaFn, notarizeOnSepoliaFn, getSepoliaRelayEnabledFn } from "@/lib/dms.functions";

interface NotarizeButtonProps {
  sha256Hash: string;
  documentId: string;
  documentName: string;
  className?: string;
  onNotarized?: () => void;
}

const STATUS_LABEL: Record<string, string> = {
  idle: "Notarize via MetaMask",
  "waiting-wallet": "Confirm in MetaMask…",
  broadcasting: "Broadcasting to Sepolia…",
  confirmed: "Notarized on Ethereum",
  error: "Retry via MetaMask",
};

export function NotarizeButton({
  sha256Hash,
  documentId,
  documentName,
  className,
  onNotarized,
}: NotarizeButtonProps) {
  const { isConnected } = useAccount();
  const { notarize, status, result, error, isLoading } = useNotarize();
  const { isNotarized, result: onChainResult, refetch, isPending: isVerifying } = useVerifyOnChain(sha256Hash);

  const [serverVerified, setServerVerified] = useState<any | null>(null);

  const serverVerify = useServerFn(verifyOnSepoliaFn);
  const relay = useServerFn(notarizeOnSepoliaFn);
  const relayEnabledFn = useServerFn(getSepoliaRelayEnabledFn);
  const [relayEnabled,setRelayEnabled] = useState(false);
  const [relaying,setRelaying] = useState(false);
  useEffect(()=>{ let active=true; relayEnabledFn().then(r=>{if(active)setRelayEnabled(r.enabled);}).catch(()=>{}); return ()=>{active=false;}; },[relayEnabledFn]);
  async function retryRelay(){
    setRelaying(true);
    try {
      const r=await relay({data:{sha256Hash,documentId,documentName}});
      if(r.success){toast.success("Sepolia digest verified."); await refetch(); onNotarized?.();}
      else toast.info("Notarization: "+r.state,{description:r.error});
    }catch{toast.error("Notarization unavailable; check authorization and cloud integrity.");}
    finally{setRelaying(false);}
  }

  const lastCompletedHash = useRef<string | null>(null);
  // Only report notarization as completed after the wallet transaction receipt
  // is mined successfully, not when the initial broadcast returns a hash.
  useEffect(() => {
    if (status !== "confirmed" || !result?.txHash ||
        lastCompletedHash.current === result.txHash) return;
    lastCompletedHash.current = result.txHash;
    toast.success("Ethereum Sepolia notarization confirmed.", {
      description: `Mined in block #${result.blockNumber}`,
      action: {
        label: "View on Etherscan",
        onClick: () => window.open(etherscanTx(result.txHash), "_blank"),
      },
    });
    void refetch();
    onNotarized?.();
  }, [status, result?.txHash, result?.blockNumber, refetch, onNotarized]);

  if (!isConfigured) {
    return (
      <div className={cn("rounded-sm border border-dashed border-amber-500/30 bg-amber-500/5 p-4 text-center space-y-2", className)}>
        <p className="text-xs text-amber-400 font-bold">
          Ethereum Sepolia configuration needs attention
        </p>
        <p className="text-[10px] text-muted-foreground">
          A DocumentNotary contract is already deployed on Sepolia. Check
          <span className="font-mono text-foreground"> VITE_ETH_NETWORK=sepolia</span>,
          <span className="font-mono text-foreground"> VITE_CHAIN_ID=11155111</span> and
          your contract address in the private .env, then restart the local app.
          Do not deploy another contract.
        </p>
      </div>
    );
  }

  async function handleMetaMaskNotarize() {
    const txHash = await notarize({ sha256Hash, documentId, documentName });
    if (txHash) {
      toast.success("Transaction submitted to Sepolia!", {
        description: `Tx: ${txHash.slice(0, 18)}…`,
        action: {
          label: "View on Etherscan",
          onClick: () => window.open(etherscanTx(txHash), "_blank"),
        },
      });
      // Confirmation and UI refresh are handled by the receipt effect above.
      // Broadcasting alone is NOT proof that the transaction succeeded.
    }
  }

  async function handleCheckLive() {
    try {
      await refetch();
      const direct = await serverVerify({ data: { sha256Hash } });
      setServerVerified(direct);
      if (direct.exists) {
        toast.success("Verified on Sepolia!", {
          description: `Anchored by ${direct.notarizedBy?.slice(0, 10)}… on ${direct.timestampFormatted || "Sepolia"}`,
        });
      } else {
        toast.info("Document not found on Sepolia yet", {
          description: "Use the notarize buttons below to anchor this SHA-256 hash on-chain.",
        });
      }
    } catch (err: any) {
      toast.error("Live verification error", { description: err?.message });
    }
  }

  const effectiveOnChain = (isNotarized && onChainResult) || (serverVerified?.exists ? serverVerified : null);

  // Already notarized — show proof
  if (effectiveOnChain) {
    const timestampMs = effectiveOnChain.timestamp
      ? (effectiveOnChain.timestamp > 1e11 ? effectiveOnChain.timestamp : effectiveOnChain.timestamp * 1000)
      : Date.now();
    const ts = new Date(timestampMs).toLocaleString();
    const notarizer = effectiveOnChain.notarizedBy || "On-Chain Wallet";

    return (
      <div className={cn("rounded-sm border border-green-500/30 bg-green-500/10 p-4 space-y-3", className)}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-green-400" />
            <div className="flex-1 min-w-0">
              <div className="font-mono text-xs font-bold text-green-400 uppercase tracking-wider flex items-center gap-2">
                Live On-Chain — Ethereum Sepolia Verified
                <span className="size-2 rounded-full bg-green-400 animate-pulse" />
              </div>
              <div className="mt-1 text-xs text-muted-foreground space-y-1 font-mono">
                <div>
                  <span className="text-muted-foreground">Notarized by:</span>{" "}
                  <a
                    href={etherscanAddress(notarizer)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-foreground hover:text-primary hover:underline"
                  >
                    {notarizer}
                  </a>
                </div>
                <div>
                  <span className="text-muted-foreground">Block Timestamp:</span>{" "}
                  <span className="text-foreground font-sans">{ts}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Document ID:</span>{" "}
                  <span className="text-primary">{effectiveOnChain.documentId || documentId}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Contract:</span>{" "}
                  <a
                    href={etherscanAddress(CONTRACT_ADDRESS)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline inline-flex items-center gap-1"
                  >
                    {CONTRACT_ADDRESS.slice(0, 10)}…{CONTRACT_ADDRESS.slice(-8)}
                    <ExternalLink className="size-2.5" />
                  </a>
                </div>
              </div>
            </div>
          </div>
          <button
            onClick={() => void handleCheckLive()}
            className="flex items-center gap-1 rounded-sm border border-green-500/30 bg-green-500/15 px-2 py-1 font-mono text-[9px] font-bold text-green-400 hover:bg-green-500/25 cursor-pointer uppercase"
            title="Re-query Sepolia smart contract"
          >
            <RefreshCw className={cn("size-2.5", isVerifying && "animate-spin")} /> Re-verify
          </button>
        </div>
      </div>
    );
  }

  // Confirmed in this session
  if (status === "confirmed" && result) {
    return (
      <div className={cn("rounded-sm border border-green-500/30 bg-green-500/10 p-4", className)}>
        <div className="flex items-start gap-2">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-green-400" />
          <div className="flex-1 min-w-0">
            <div className="font-mono text-[11px] font-bold text-green-400 uppercase tracking-wider">
              Mined on Sepolia — Block #{result.blockNumber}
            </div>
            <a
              href={etherscanTx(result.txHash)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 flex items-center gap-1 font-mono text-[10px] text-primary hover:underline"
            >
              <ExternalLink className="size-2.5" />
              View Transaction on Etherscan
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2">
        <div className="text-[11px] font-mono text-muted-foreground">
          Sepolia Contract:{" "}
          <a
            href={etherscanAddress(CONTRACT_ADDRESS)}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary hover:underline font-bold"
          >
            {CONTRACT_ADDRESS.slice(0, 8)}…{CONTRACT_ADDRESS.slice(-6)}
          </a>
        </div>
        <button
          onClick={() => void handleCheckLive()}
          disabled={isVerifying}
          className="flex items-center gap-1 font-mono text-[10px] text-muted-foreground hover:text-foreground cursor-pointer"
        >
          <RefreshCw className={cn("size-3", isVerifying && "animate-spin")} /> Check On-Chain
        </button>
      </div>

      <div className="space-y-2">
        {relayEnabled && <button type="button" disabled={relaying} onClick={()=>void retryRelay()} className="rounded-sm border border-primary/40 px-3 py-2 text-xs font-bold text-primary disabled:opacity-50">{relaying ? "Checking Sepolia…" : "Retry authorized automatic notarization"}</button>}
        {/* Manual wallet signing remains optional. */}
        <button
          id={`notarize-btn-${documentId}`}
          onClick={() => void handleMetaMaskNotarize()}
          disabled={isLoading || !isConnected}
          className={cn(
            "flex items-center justify-center gap-1.5 rounded-sm border px-3 py-2 font-mono text-xs font-bold uppercase tracking-wider transition-all cursor-pointer",
            isLoading
              ? "border-primary/30 bg-primary/10 text-primary/70"
              : "border-border bg-background text-foreground hover:bg-accent hover:border-primary/50",
            "disabled:opacity-50 disabled:cursor-not-allowed"
          )}
        >
          {isLoading ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Link2 className="size-3.5" />
          )}
          {STATUS_LABEL[status]}
        </button>
      </div>

      {/* No wallet is needed to use the DMS or independently verify a hash.
          Only a real, NEW on-chain transaction requires wallet approval. */}
      {!isConnected && (
        <div className="rounded-sm border border-border bg-muted/20 px-3 py-3 space-y-2">
          <div className="text-xs font-semibold text-foreground">
            Wallet optional — document features and verification still work.
          </div>
          <p className="text-[11px] text-muted-foreground">
            You can upload and review documents, check SHA-256 integrity, and use
            &quot;Check On-Chain&quot; above without MetaMask. To record a new
            permanent Sepolia transaction, use the administrator-authorized relay if configured, or connect a wallet with Sepolia test ETH for manual signing.
          </p>
          <WalletButton />
        </div>
      )}

      {/* Errors */}
      {error && (
        <div className="flex items-start gap-1.5 rounded-sm border border-destructive/30 bg-destructive/10 p-2.5 text-[10px] text-destructive">
          <AlertCircle className="mt-0.5 size-3 shrink-0" />
          {error}
        </div>
      )}

      {status === "waiting-wallet" && (
        <p className="text-center text-[10px] text-muted-foreground">
          👆 Check MetaMask popup to confirm the transaction
        </p>
      )}
      {status === "broadcasting" && (
        <p className="text-center text-[10px] text-muted-foreground">
          ⏳ Waiting for Sepolia block confirmation (~12 seconds)…
        </p>
      )}
    </div>
  );
}

