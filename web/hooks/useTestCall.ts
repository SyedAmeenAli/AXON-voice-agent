"use client";

import { useState } from "react";
import { ApiError, runDevTestCall, type TestCallResult, type TestCallScenario } from "@/lib/api";

export function useTestCall() {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<TestCallResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(scenario: TestCallScenario) {
    setRunning(true);
    setError(null);
    try {
      const res = await runDevTestCall(scenario);
      setResult(res);
      return res;
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Unknown error";
      setError(message);
      throw err;
    } finally {
      setRunning(false);
    }
  }

  return { run, running, result, error };
}
