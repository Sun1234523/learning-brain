"use client";

import { useState, useEffect } from "react";

const STORAGE_KEY = "learning_brain_user_id";

export function getOrCreateUserId(): string {
  if (typeof window === "undefined") return "";
  let userId = localStorage.getItem(STORAGE_KEY);
  if (!userId) {
    userId = crypto.randomUUID();
    localStorage.setItem(STORAGE_KEY, userId);
  }
  return userId;
}

export function useUserId(): string {
  const [userId, setUserId] = useState("");
  useEffect(() => { setUserId(getOrCreateUserId()); }, []);
  return userId;
}

export function fetchWithUser(url: string, options: RequestInit = {}): Promise<Response> {
  const userId = getOrCreateUserId();
  return fetch(url, {
    ...options,
    headers: { ...(options.headers || {}), "x-user-id": userId },
  });
}
