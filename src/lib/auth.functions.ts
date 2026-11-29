/* ─────────────────────────────────────────────────────────────
 *  Vigil.OS — Auth server functions (TanStack Start)
 * ───────────────────────────────────────────────────────────── */

import { createServerFn } from "@tanstack/react-start";
import { setCookie, getCookie, deleteCookie } from "@tanstack/react-start/server";
import { z } from "zod";
import { ROLES } from "./dms-types";

export const loginFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        email: z.string().email(),
        password: z.string().min(1),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { loginUser } = await import("./auth.server");
    const result = await loginUser(data.email, data.password);
    if ("error" in result) {
      return { success: false as const, error: result.error };
    }
    setCookie("vigil_session", result.sessionId, { httpOnly: true, sameSite: "strict", secure: process.env["NODE_ENV"] === "production", path: "/", maxAge: 86400 });
    return {
      success: true as const,
      user: {
        id: result.user.id,
        name: result.user.name,
        email: result.user.email,
        badge: result.user.badge,
        role: result.user.role,
      },
    };
  });

export const logoutFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({}).parse(input),
  )
  .handler(async ({ data }) => {
    const { logoutUser } = await import("./auth.server");
    await logoutUser(getCookie("vigil_session") ?? "");
    deleteCookie("vigil_session", { path: "/" });
    return { success: true };
  });

export const getSessionFn = createServerFn({ method: "GET" })
  .inputValidator((input) =>
    z.object({}).parse(input),
  )
  .handler(async ({ data }) => {
    const { getCurrentUserFromSession } = await import("./auth.server");
    const actor = await getCurrentUserFromSession(getCookie("vigil_session"));
    return actor;
  });

export const changePasswordFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        oldPassword: z.string().min(1),
        newPassword: z.string().min(6),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { validateSession, changeUserPassword } = await import(
      "./auth.server"
    );
    const session = validateSession(getCookie("vigil_session") ?? "");
    if (!session) throw new Error("Session expired. Please log in again.");
    const { getCurrentUserFromSession } = await import("./auth.server");
    if (!await getCurrentUserFromSession(session.sessionId)) throw new Error("Inactive session.");
    return changeUserPassword(
      session.userId,
      data.oldPassword,
      data.newPassword,
    );
  });

export const createUserFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        name: z.string().min(2),
        email: z.string().email(),
        badge: z.string().min(2),
        role: z.enum(ROLES),
        password: z.string().min(6),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { validateSession, createUser } = await import("./auth.server");
    const { loadRegistry } = await import("./registry.server");
    const session = validateSession(getCookie("vigil_session") ?? "");
    if (!session) throw new Error("Session expired.");
    const reg = await loadRegistry();
    const actor = reg.users.find((u) => u.id === session.userId);
    if (!actor?.isActive) throw new Error("User not found.");
    const user = await createUser({
      actor: {
        id: actor.id,
        name: actor.name,
        badge: actor.badge,
        role: actor.role,
      },
      name: data.name,
      email: data.email,
      badge: data.badge,
      role: data.role,
      password: data.password,
    });
    return { id: user.id };
  });

export const updateUserFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        userId: z.string(),
        name: z.string().optional(),
        role: z.enum(ROLES).optional(),
        isActive: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { validateSession, updateUser } = await import("./auth.server");
    const { loadRegistry } = await import("./registry.server");
    const session = validateSession(getCookie("vigil_session") ?? "");
    if (!session) throw new Error("Session expired.");
    const reg = await loadRegistry();
    const actor = reg.users.find((u) => u.id === session.userId);
    if (!actor?.isActive) throw new Error("User not found.");
    const user = await updateUser({
      actor: {
        id: actor.id,
        name: actor.name,
        badge: actor.badge,
        role: actor.role,
      },
      userId: data.userId,
      name: data.name,
      role: data.role,
      isActive: data.isActive,
    });
    return { id: user.id };
  });

export const listUsersFn = createServerFn({ method: "GET" })
  .inputValidator((input) =>
    z.object({}).parse(input),
  )
  .handler(async ({ data }) => {
    const { validateSession } = await import("./auth.server");
    const { loadRegistry } = await import("./registry.server");
    const session = validateSession(getCookie("vigil_session") ?? "");
    if (!session) throw new Error("Session expired.");
    const reg = await loadRegistry();
    if (!reg.users.some(u => u.id === session.userId && u.isActive && u.role === "ADMIN")) throw new Error("Administrator access required.");
    return reg.users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      badge: u.badge,
      role: u.role,
      isActive: u.isActive,
      createdAt: u.createdAt,
      lastLoginAt: u.lastLoginAt,
    }));
  });
