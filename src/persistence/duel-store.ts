"use client";

import type { DuelSession } from "@/domain/duel/duel";
import type { NoughtsSession } from "@/domain/noughts/noughts";
import type { TrumpSession } from "@/domain/trumps/trumps";
import { createMatchStore } from "./match-store";

export const duelStore = createMatchStore<DuelSession>("draft-xi:duels:v1");
export const trumpStore = createMatchStore<TrumpSession>("draft-xi:trumps:v1", 5);
export const noughtsStore = createMatchStore<NoughtsSession>("draft-xi:noughts:v1");
