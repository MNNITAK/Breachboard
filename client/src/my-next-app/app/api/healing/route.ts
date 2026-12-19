/**
 * API Route: Self-Healing Sessions
 * CRUD for healing session records. Persistence is optional: without
 * MONGO_URI every handler answers 503.
 */

import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../../lib/dbConnection';
import { resolveUserId } from '../../../lib/currentUser';
import SelfHealing from '../../../lib/models/SelfHealing';
import {
  errorResponse,
  isPlainObject,
  parseEnum,
  parseId,
  parseJsonObject,
  parsePagination,
  requireObject,
  RequestError,
} from '../../../lib/routeHelpers';

const HEALING_STATUSES = [
  'initiated',
  'analyzing_vulnerabilities',
  'generating_recommendations',
  'creating_healed_architecture',
  'assessment_complete',
  'completed',
  'failed',
] as const;
const TRIGGER_TYPES = ['manual', 'scheduled', 'post_attack', 'compliance_check', 'incident_response'] as const;
const USER_DECISIONS = ['accepted', 'rejected'] as const;

const stringList = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

/**
 * GET /api/healing - List a user's healing sessions
 * Query params: user_id, limit, offset, status, trigger_type
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = await resolveUserId(searchParams.get('user_id'));
    const { limit, offset } = parsePagination(searchParams);
    const status = parseEnum(searchParams.get('status'), HEALING_STATUSES, 'status');
    const triggerType = parseEnum(searchParams.get('trigger_type'), TRIGGER_TYPES, 'trigger_type');

    await connectToDatabase();
    const sessions = await SelfHealing.find({
      user_id: userId,
      ...(status ? { healing_status: status } : {}),
      ...(triggerType ? { trigger_type: triggerType } : {}),
    })
      .sort({ initiated_at: -1 })
      .skip(offset)
      .limit(limit)
      .lean();

    return NextResponse.json({ success: true, data: sessions, count: sessions.length });
  } catch (error) {
    return errorResponse(error, 'Failed to fetch healing sessions');
  }
}

/**
 * POST /api/healing - Start a healing session
 */
export async function POST(request: NextRequest) {
  try {
    const body = await parseJsonObject(request);
    const userId = await resolveUserId(body.user_id);
    const originalArchitecture = requireObject(body.original_architecture, 'original_architecture');
    const triggerType = parseEnum(body.trigger_type, TRIGGER_TYPES, 'trigger_type') ?? 'manual';

    await connectToDatabase();
    const saved = await new SelfHealing({
      user_id: userId,
      original_architecture: originalArchitecture,
      trigger_type: triggerType,
      trigger_id: typeof body.trigger_id === 'string' ? body.trigger_id : undefined,
      healing_status: 'initiated',
    }).save();

    return NextResponse.json(
      { success: true, data: saved, message: 'Healing session initiated successfully' },
      { status: 201 }
    );
  } catch (error) {
    return errorResponse(error, 'Failed to start healing session');
  }
}

/**
 * PUT /api/healing - Update a healing session
 */
export async function PUT(request: NextRequest) {
  try {
    const body = await parseJsonObject(request);
    const sessionId = parseId(body.healing_session_id, 'healing_session_id');
    const userId = await resolveUserId(body.user_id);
    const status = parseEnum(body.healing_status, HEALING_STATUSES, 'healing_status');
    const decision = parseEnum(body.user_decision, USER_DECISIONS, 'user_decision');

    await connectToDatabase();
    const session = await SelfHealing.findOne({ healing_session_id: sessionId, user_id: userId });
    if (!session) {
      throw new RequestError('Healing session not found', 404);
    }

    if (status) session.updateStatus(status);
    if (Array.isArray(body.detected_vulnerabilities)) {
      session.detected_vulnerabilities = body.detected_vulnerabilities;
    }
    if (Array.isArray(body.recommended_actions)) session.recommended_actions = body.recommended_actions;
    if (isPlainObject(body.healed_architecture)) session.healed_architecture = body.healed_architecture;
    if (isPlainObject(body.healing_assessment)) session.healing_assessment = body.healing_assessment;
    if (decision === 'accepted') session.acceptHealing(stringList(body.accepted_actions));
    if (decision === 'rejected') {
      session.rejectHealing(
        stringList(body.rejected_actions),
        typeof body.user_feedback === 'string' ? body.user_feedback : ''
      );
    }

    const updated = await session.save();
    return NextResponse.json({
      success: true,
      data: updated,
      message: 'Healing session updated successfully',
    });
  } catch (error) {
    return errorResponse(error, 'Failed to update healing session');
  }
}

/**
 * DELETE /api/healing - Delete a healing session
 * Query params: healing_session_id, user_id
 */
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const sessionId = parseId(searchParams.get('healing_session_id'), 'healing_session_id');
    const userId = await resolveUserId(searchParams.get('user_id'));

    await connectToDatabase();
    const result = await SelfHealing.deleteOne({ healing_session_id: sessionId, user_id: userId });
    if (result.deletedCount === 0) {
      throw new RequestError('Healing session not found', 404);
    }

    return NextResponse.json({ success: true, message: 'Healing session deleted successfully' });
  } catch (error) {
    return errorResponse(error, 'Failed to delete healing session');
  }
}
