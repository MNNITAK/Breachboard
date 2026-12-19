/**
 * Attack validation and architecture correction, served by the analysis backend.
 *
 * There is deliberately no offline fallback here: if the backend cannot be
 * reached, callers get an ApiError and must show it. Inventing a result would
 * present made-up security findings as if they were real.
 */

import {
  ConfiguredAttack,
  AttackValidationResult,
  SuggestedArchitecture,
} from '../types/attack';
import { Architecture } from '../types';
import { postJson } from '../config/api';

export const agentService = {
  /** Ask the backend whether the attack is feasible against the architecture. */
  validateAttack(
    attack: ConfiguredAttack,
    architecture: Architecture
  ): Promise<AttackValidationResult> {
    return postJson<AttackValidationResult>('validate-attack', { attack, architecture });
  },

  /** Ask the backend for an architecture that mitigates the attack. */
  getCorrectedArchitecture(
    attack: ConfiguredAttack,
    architecture: Architecture
  ): Promise<SuggestedArchitecture> {
    return postJson<SuggestedArchitecture>('correct-architecture', { attack, architecture });
  },
};
