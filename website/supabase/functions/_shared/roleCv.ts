// The extension's role-cv.js, unchanged (roleCvSource.js is a copy of it;
// tests/roleCv.test.ts checks the two files are the same).
// @ts-nocheck
import "./roleCvSource.js";
export const RoleCv: {
  finish: (cv: string, opts: { title: string; posting: string; facts: string }) => { text: string; changed: boolean; family: string; why?: string };
  strong: (line: string) => [string, string, string] | null;
  familyOf: (title: string, posting?: string) => { id: string; label: string; by: string };
} = (globalThis as any).RoleCv;
