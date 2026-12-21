import { expect, type Page } from "@playwright/test";
import { assert } from "es-toolkit";
import type { HttpMock, MockRouteOptions } from "../setup/http-mock";

const httpMocks = new WeakMap<Page, HttpMock>();

export function attachHttpMock(page: Page, httpMock: HttpMock) {
  httpMocks.set(page, httpMock);
}

export function mockHttp(
  page: Page,
  method: string,
  url: string,
  status: number,
  body: unknown,
  options?: MockRouteOptions,
) {
  httpMockFor(page).register(method, url, status, body, options);
}

export async function expectHttpRequest(
  page: Page,
  method: string,
  url: string,
  expected: Record<string, unknown>,
) {
  await expect
    .poll(() => httpMockFor(page).requests(method, url))
    .toEqual(expect.arrayContaining([expect.objectContaining(expected)]));
}

export async function expectOpenHttpRequests(
  page: Page,
  method: string,
  url: string,
  count: number,
) {
  await expect
    .poll(() => httpMockFor(page).openRequests(method, url))
    .toBe(count);
}

export function expectNoUnexpectedRequests(page: Page) {
  const { unexpectedRequests } = httpMockFor(page);

  expect(
    unexpectedRequests,
    `Unexpected network requests:\n${unexpectedRequests.join("\n")}`,
  ).toHaveLength(0);
}

function httpMockFor(page: Page) {
  const httpMock = httpMocks.get(page);
  assert(httpMock, "Every page is attached to a mock when it is created");
  return httpMock;
}
