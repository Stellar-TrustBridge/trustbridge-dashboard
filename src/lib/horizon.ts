import "server-only";

import { Horizon } from "stellar-sdk";

import { buildCacheKey, verificationCache } from "@/lib/cache";
import { DEFAULT_ASSET, DEFAULT_HORIZON_URL } from "@/lib/constants";
import {
  buildCheckResult,
  buildNotFoundCheckResult,
  computeSpendableXlmBalance,
  getHorizonErrorMessage,
  isAccountNotFoundError,
} from "@/lib/readiness";
import { withRetry } from "@/lib/retry";
import {
  isValidStellarAddress,
  normalizeStellarAddress,
} from "@/lib/stellar";
import { CircuitBreaker, CircuitBreakerOpenError } from "@/lib/circuit-breaker";
import type { HorizonCheckResult } from "@/types";

type AccountBalance = Horizon.HorizonApi.BalanceLine;

type AccountSponsorshipFields = {
  num_sponsoring: number;
  num_sponsored: number;
};

function getHorizonServer(): Horizon.Server {
  const url =
    process.env.NEXT_PUBLIC_HORIZON_URL?.trim() || DEFAULT_HORIZON_URL;
  return new Horizon.Server(url);
}

const horizonCircuitBreaker = new CircuitBreaker();

export function getHorizonCircuitBreakerState(): string {
  return horizonCircuitBreaker.getState();
}

export function getHorizonCircuitBreakerMetrics(): ReturnType<
  typeof horizonCircuitBreaker.getMetrics
> {
  return horizonCircuitBreaker.getMetrics();
}

async function loadAccountFromHorizon(
  address: string
){
  return getHorizonServer().loadAccount(address);
}

function isMatchingTrustline(
  balance: AccountBalance,
  assetCode: string,
  assetIssuer: string
): boolean {
  if (
    balance.asset_type === "native" ||
    balance.asset_type === "liquidity_pool_shares"
  ) {
    return false;
  }

  return (
    "asset_code" in balance &&
    balance.asset_code === assetCode &&
    "asset_issuer" in balance &&
    balance.asset_issuer === assetIssuer
  );
}

export function isTrustlineAuthorized(
  balance: AccountBalance | undefined
): boolean {
  if (!balance) return false;
  if ("is_authorized" in balance && typeof balance.is_authorized === "boolean") {
    return balance.is_authorized;
  }
  return true;
}

export interface CheckOptions {
  useCache?: boolean;
  retries?: number;
}

export async function checkStellarAddress(
  address: string,
  assetCode: string = DEFAULT_ASSET.code,
  assetIssuer: string = DEFAULT_ASSET.issuer,
  options: CheckOptions = {}
): Promise<HorizonCheckResult> {
  const { useCache = true, retries = 3 } = options;
  const trimmed = normalizeStellarAddress(address);

  if (!trimmed) {
    return buildCheckResult(false, false, "0", ["Address is required"]);
  }

  if (!isValidStellarAddress(trimmed)) {
    return buildCheckResult(false, false, "0", [
      "Invalid Stellar public key (must be a valid G-address)",
    ]);
  }

  const cacheKey = buildCacheKey("horizon", trimmed, assetCode, assetIssuer);
  if (useCache) {
    const cached = verificationCache.get(cacheKey) as HorizonCheckResult | null;
    if (cached) return cached;
  }

  try {
    const account = await horizonCircuitBreaker.call(() =>
      withRetry(() => loadAccountFromHorizon(trimmed), {
        attempts: retries,
        shouldRetry: (error) =>
          !isAccountNotFoundError(getHorizonErrorMessage(error)),
      })
    );

    const nativeBalance = account.balances.find(
      (balance) => balance.asset_type === "native"
    );
    const xlmBalance = nativeBalance?.balance ?? "0";
    const sellingLiabilities =
      (nativeBalance && "selling_liabilities" in nativeBalance
        ? nativeBalance.selling_liabilities
        : undefined) ?? "0";
    const { num_sponsoring, num_sponsored } =
      account as unknown as AccountSponsorshipFields;
    const spendableXlmBalance = computeSpendableXlmBalance(xlmBalance, {
      subentryCount: account.subentry_count,
      numSponsoring: num_sponsoring,
      numSponsored: num_sponsored,
      sellingLiabilities,
    });

    const trustlineBalance = account.balances.find((balance) =>
      isMatchingTrustline(balance, assetCode, assetIssuer)
    );
    const result = buildCheckResult(
      true,
      Boolean(trustlineBalance),
      xlmBalance,
      [],
      isTrustlineAuthorized(trustlineBalance),
      spendableXlmBalance
    );

    if (useCache) verificationCache.set(cacheKey, result);
    return result;
  } catch (error) {
    if (error instanceof CircuitBreakerOpenError) {
      return buildCheckResult(false, false, "0", [
        "Horizon is temporarily unavailable. Please try again later.",
      ]);
    }

    const message = getHorizonErrorMessage(error);
    if (isAccountNotFoundError(message)) {
      const result = buildNotFoundCheckResult();
      if (useCache) verificationCache.set(cacheKey, result);
      return result;
    }

    return buildCheckResult(false, false, "0", [`Horizon error: ${message}`]);
  }
}
