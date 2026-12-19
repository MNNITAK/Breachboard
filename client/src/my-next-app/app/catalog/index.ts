/**
 * The detailed component catalog, one file per area. The list of types, their
 * categories and labels come from taxonomy.ts (generated from the backend's
 * rules/taxonomy.py); these files hold each type's configuration form,
 * common vulnerabilities and icon.
 */

import type { LucideIcon } from 'lucide-react';
import type { ComponentConfiguration } from '../types';
import * as clientsEdgeExternal from './clients-edge-external';
import * as computeData from './compute-data';
import * as messagingAiObservability from './messaging-ai-observability';
import * as networkIndustrial from './network-industrial';
import * as securityIdentityDevops from './security-identity-devops';

const FILES = [clientsEdgeExternal, networkIndustrial, securityIdentityDevops, computeData, messagingAiObservability];

export const CATALOG_COMPONENTS: ComponentConfiguration[] = FILES.flatMap((file) => file.COMPONENTS);
export const CATALOG_ICONS: Record<string, LucideIcon> = Object.assign({}, ...FILES.map((file) => file.ICONS));
