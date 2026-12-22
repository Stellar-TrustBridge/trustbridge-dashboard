import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockSimulateTransaction, mockIsSimulationError } = vi.hoisted(() => ({
  mockSimulateTransaction: vi.fn(),
  mockIsSimulationError: vi.fn(),
}));

vi.mock("stellar-sdk", () => {
  class FakeServer {
    simulateTransaction = mockSimulateTransaction;
  }
  class FakeAccount {
    constructor(public address: string, public seq: string) {}
  }
  class FakeContract {
    constructor(public id: string) {}
    call() {
      return { fn: "call" };
    }
  }
  class FakeTransactionBuilder {
    addOperation() {
      return this;
    }
    setTimeout() {
      return this;
    }
    build() {
      return { built: true };
    }
  }
  return {
    rpc: {
      Server: FakeServer,
      Api: { isSimulationError: mockIsSimulationError },
    },
    scValToNative: (v: unknown) => v,
    nativeToScVal: (v: unknown) => v,
    Contract: FakeContract,
    TransactionBuilder: FakeTransactionBuilder,
    Account: FakeAccount,
  };
});

import { simulateContractReadString, SorobanReadError } from "../soroban";

describe("simulateContractReadString", () => {
  beforeEach(() => {
    mockSimulateTransaction.mockReset();
    mockIsSimulationError.mockReset();
    mockIsSimulationError.mockReturnValue(false);
  });

  it("returns the string value for a successful simulation", async () => {
    mockSimulateTransaction.mockResolvedValue({
      result: { retval: "hello-world" },
    });

    const result = await simulateContractReadString(
      "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM",
      "name",
      []
    );

    expect(result).toBe("hello-world");
    expect(mockSimulateTransaction).toHaveBeenCalledTimes(1);
  });

  it("throws a typed error when the decoded result is not a string", async () => {
    mockSimulateTransaction.mockResolvedValue({
      result: { retval: 42 },
    });

    await expect(
      simulateContractReadString(
        "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM",
        "totalSupply",
        []
      )
    ).rejects.toMatchObject({
      name: "SorobanReadError",
      code: "NON_STRING_RESULT",
    });
  });

  it("throws a typed error when simulation returns an RPC error", async () => {
    mockSimulateTransaction.mockResolvedValue({
      error: "HostError: simulation failed",
    });
    mockIsSimulationError.mockReturnValue(true);

    await expect(
      simulateContractReadString(
        "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM",
        "name",
        []
      )
    ).rejects.toMatchObject({
      name: "SorobanReadError",
      code: "SIMULATION_ERROR",
    });
  });

  it("throws a typed error when the RPC call fails", async () => {
    mockSimulateTransaction.mockRejectedValue(new Error("Request timed out"));

    await expect(
      simulateContractReadString(
        "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM",
        "name",
        []
      )
    ).rejects.toMatchObject({
      name: "SorobanReadError",
      code: "RPC_ERROR",
    });
  });

  it("throws MISSING_CONTRACT_ID for undefined, empty, whitespace, number, and object", async () => {
    const badValues = [undefined, "", " ", 123, {}];

    for (const value of badValues) {
      const err = await simulateContractReadString(
        value as unknown as string,
        "name",
        []
      ).catch((e: unknown) => e);

      expect(err).toBeInstanceOf(SorobanReadError);
      expect(err).toMatchObject({ code: "MISSING_CONTRACT_ID" });
    }

    expect(mockSimulateTransaction).not.toHaveBeenCalled();
  });
});
