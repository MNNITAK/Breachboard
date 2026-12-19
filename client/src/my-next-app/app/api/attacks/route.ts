/**
 * API Route: Attack Simulations
 * CRUD for attack simulation records. Persistence is optional: without
 * MONGO_URI every handler answers 503.
 */

import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../../lib/dbConnection';
import { resolveUserId } from '../../../lib/currentUser';
import AttackSimulation from '../../../lib/models/AttackSimulation';
import {
  errorResponse,
  isPlainObject,
  parseEnum,
  parseId,
  parseJsonObject,
  parsePagination,
  requireObject,
  RequestError,
  toParameterList,
} from '../../../lib/routeHelpers';

const SIMULATION_STATUSES = [
  'configured',
  'validating',
  'validated',
  'generating_suggestion',
  'completed',
  'failed',
] as const;
const USER_DECISIONS = ['accepted', 'rejected'] as const;

/**
 * GET /api/attacks - List a user's attack simulations
 * Query params: user_id, limit, offset, status
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = await resolveUserId(searchParams.get('user_id'));
    const { limit, offset } = parsePagination(searchParams);
    const status = parseEnum(searchParams.get('status'), SIMULATION_STATUSES, 'status');

    await connectToDatabase();
    const attacks = await AttackSimulation.find({
      user_id: userId,
      ...(status ? { simulation_status: status } : {}),
    })
      .sort({ created_at: -1 })
      .skip(offset)
      .limit(limit)
      .lean();

    return NextResponse.json({ success: true, data: attacks, count: attacks.length });
  } catch (error) {
    return errorResponse(error, 'Failed to fetch attacks');
  }
}

/**
 * POST /api/attacks - Record a configured attack against an architecture
 */
export async function POST(request: NextRequest) {
  try {
    const body = await parseJsonObject(request);
    const userId = await resolveUserId(body.user_id);
    const configuredAttack = requireObject(body.configured_attack, 'configured_attack');
    // `target_architecture` is the name older clients send for the same thing
    const architecture = requireObject(
      body.original_architecture ?? body.target_architecture,
      'original_architecture'
    );

    await connectToDatabase();
    const saved = await new AttackSimulation({
      user_id: userId,
      configured_attack: {
        ...configuredAttack,
        parameters: toParameterList(configuredAttack.parameters),
      },
      original_architecture: architecture,
      simulation_status: 'configured',
    }).save();

    return NextResponse.json(
      {
        success: true,
        data: saved,
        // Alias kept for older clients that read attack_session_id
        attack_session_id: saved.simulation_id,
        message: 'Attack simulation saved successfully',
      },
      { status: 201 }
    );
  } catch (error) {
    return errorResponse(error, 'Failed to save attack simulation');
  }
}

/**
 * PUT /api/attacks - Update an attack simulation
 */
export async function PUT(request: NextRequest) {
  try {
    const body = await parseJsonObject(request);
    const simulationId = parseId(body.simulation_id ?? body.attack_session_id, 'simulation_id');
    const userId = await resolveUserId(body.user_id);
    const status = parseEnum(
      body.simulation_status ?? body.attack_status,
      SIMULATION_STATUSES,
      'simulation_status'
    );
    const decision = parseEnum(body.user_decision, USER_DECISIONS, 'user_decision');

    await connectToDatabase();
    const simulation = await AttackSimulation.findOne({ simulation_id: simulationId, user_id: userId });
    if (!simulation) {
      throw new RequestError('Attack simulation not found', 404);
    }

    if (status) simulation.updateStatus(status);
    if (isPlainObject(body.validation_result)) simulation.validation_result = body.validation_result;
    if (isPlainObject(body.suggested_architecture)) {
      simulation.suggested_architecture = body.suggested_architecture;
    }
    if (decision === 'accepted') simulation.acceptSuggestion();
    if (decision === 'rejected') simulation.rejectSuggestion();

    const updated = await simulation.save();
    return NextResponse.json({
      success: true,
      data: updated,
      message: 'Attack simulation updated successfully',
    });
  } catch (error) {
    return errorResponse(error, 'Failed to update attack simulation');
  }
}

/**
 * DELETE /api/attacks - Delete an attack simulation
 * Query params: simulation_id (or attack_session_id), user_id
 */
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const simulationId = parseId(
      searchParams.get('simulation_id') ?? searchParams.get('attack_session_id'),
      'simulation_id'
    );
    const userId = await resolveUserId(searchParams.get('user_id'));

    await connectToDatabase();
    const result = await AttackSimulation.deleteOne({ simulation_id: simulationId, user_id: userId });
    if (result.deletedCount === 0) {
      throw new RequestError('Attack simulation not found', 404);
    }

    return NextResponse.json({ success: true, message: 'Attack simulation deleted successfully' });
  } catch (error) {
    return errorResponse(error, 'Failed to delete attack simulation');
  }
}
