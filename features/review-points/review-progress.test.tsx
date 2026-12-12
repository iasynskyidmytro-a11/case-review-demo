// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getQueryClient } from "@/app/cases/query-client";
import { ReviewProgress } from "@/features/review-points/review-progress";
import {
  button,
  list,
  POINTS,
  page,
  saved,
} from "@/features/review-points/test-kit";
import {
  problem,
  server,
  wait,
  waitForTheMock,
} from "@/lib/mock-api/component-test-kit";
import { openMock, settled } from "@/lib/mock-api/test-kit";

const PROGRESS = /of \d+ decided$/;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  getQueryClient().clear();
  vi.useRealTimers();
});

function progress(): string[] {
  return screen
    .queryAllByText(PROGRESS, { selector: "p" })
    .map((line) => line.textContent);
}

function withProgress(api: Parameters<typeof page>[0]) {
  return page(api, <ReviewProgress caseId="demo" />);
}

describe("with the mock of the demo behind the API client", () => {
  it("is not there while the list loads, then counts the decided points, with one request for the list", async () => {
    const { api } = openMock();
    await settled(
      api.putReviewPointDecision("demo", "rp-3", { outcome: "rejected" }),
    );
    const asked = vi.spyOn(api, "listReviewPoints");

    render(withProgress(api));
    const whileLoading = progress();
    await waitForTheMock();

    expect(whileLoading).toEqual([]);
    expect(progress()).toEqual(["1 of 6 decided"]);
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it("follows a decision at once, stays when it is saved, and is said with the decision", async () => {
    render(withProgress(openMock().api));
    await waitForTheMock();

    fireEvent.click(button(0, "Accept"));
    await wait();
    const atOnce = progress();
    await saved();
    fireEvent.click(button(1, "Reject"));
    fireEvent.click(button(1, "Reject"));
    await saved();

    expect(atOnce).toEqual(["1 of 6 decided"]);
    expect(progress()).toEqual(["2 of 6 decided"]);
    expect(screen.getByRole("status")).toHaveTextContent("2 of 6 decided.");
  });

  it("goes back when the save fails", async () => {
    const { api, mock } = openMock();
    render(withProgress(api));
    await waitForTheMock();
    mock.failNextSave();

    fireEvent.click(button(0, "Accept"));
    await wait();
    const atOnce = progress();
    await saved();

    expect(atOnce).toEqual(["1 of 6 decided"]);
    expect(progress()).toEqual(["0 of 6 decided"]);
  });

  it("goes down with an undo", async () => {
    const { api } = openMock();
    await settled(
      api.putReviewPointDecision("demo", "rp-1", { outcome: "accepted" }),
    );
    render(withProgress(api));
    await waitForTheMock();

    fireEvent.click(button(0, "Undo"));
    await wait();
    const atOnce = progress();
    await saved();

    expect(atOnce).toEqual(["0 of 6 decided"]);
    expect(progress()).toEqual(["0 of 6 decided"]);
  });
});

describe("with no list to count", () => {
  it.each([
    ["the list could not be loaded", () => problem(500)],
    ["the API has no such case", () => problem(404)],
    ["the case has no points", () => list([])],
  ])("is not there when %s", async (_case, given) => {
    const { api, answer } = server();
    render(withProgress(api));

    await answer(given());

    expect(progress()).toEqual([]);
  });

  it("comes with the list when the next try brings it", async () => {
    const { api, answer } = server();
    render(withProgress(api));
    await answer(problem(500));

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await wait();
    const whileAsking = progress();
    await answer(list(POINTS));

    expect(whileAsking).toEqual([]);
    expect(progress()).toEqual(["0 of 6 decided"]);
  });
});
