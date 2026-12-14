import { describe, expect, it } from "vitest";
import { ApiError } from "./http";
import { queryRetry } from "./queryRetry";

describe("queryRetry", () => {
  it("tries a network or server error once more", () => {
    expect(queryRetry(0, new TypeError("Failed to fetch"))).toBe(true);
    expect(queryRetry(0, new ApiError(503, "Service Unavailable"))).toBe(true);
    expect(queryRetry(1, new ApiError(503, "Service Unavailable"))).toBe(false);
  });

  it("never retries a 4xx", () => {
    expect(queryRetry(0, new ApiError(404, "Not Found"))).toBe(false);
    expect(queryRetry(0, new ApiError(422, "Unprocessable Entity"))).toBe(false);
  });
});
