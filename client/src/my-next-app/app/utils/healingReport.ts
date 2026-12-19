/**
 * Healing report download.
 *
 * The report endpoint takes the same `architecture` body as `/heal` and returns
 * a PDF, so the report always describes the architecture currently on the canvas.
 */

import { ApiError, postForBlob } from '../config/api';
import { FlowEdge, FlowNode, flowToHealingArchitecture } from './architectureConversion';

export function healingReportFilename(date: Date = new Date()): string {
  return `insightx_healing_report_${date.toISOString().split('T')[0]}.pdf`;
}

/** Request the PDF report and hand it to the browser as a download. */
export async function downloadHealingReport(
  nodes: readonly FlowNode[],
  edges: readonly FlowEdge[]
): Promise<void> {
  const blob = await postForBlob('healing-report/pdf', {
    architecture: flowToHealingArchitecture(nodes, edges),
  });

  if (blob.size === 0) {
    throw new ApiError('The backend returned an empty report.');
  }

  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = healingReportFilename();
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    URL.revokeObjectURL(url);
  }
}
