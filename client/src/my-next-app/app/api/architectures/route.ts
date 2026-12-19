/**
 * API Route: Architectures Storage
 * CRUD for saved architectures. Persistence is optional: without MONGO_URI
 * every handler answers 503 and the app keeps using browser storage.
 */

import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../../lib/dbConnection';
import { resolveUserId } from '../../../lib/currentUser';
import ArchitectureStorage from '../../../lib/models/ArchitectureStorage';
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

const TRIGGER_TYPES = ['manual_save', 'attack_mitigation', 'self_healing', 'ai_suggestion'] as const;
const SECURITY_LEVELS = ['low', 'medium', 'high'] as const;

const asString = (value: unknown, fallback: string): string =>
  typeof value === 'string' && value.trim() ? value : fallback;

/** Validate an architecture payload and normalise it into a version document. */
function toVersionData(architectureData: Record<string, unknown>) {
  const { nodes, connections, network_zones: networkZones } = architectureData;
  if (!Array.isArray(nodes)) {
    throw new RequestError('architecture_data.nodes must be an array');
  }
  if (connections !== undefined && !Array.isArray(connections)) {
    throw new RequestError('architecture_data.connections must be an array');
  }
  if (networkZones !== undefined && !Array.isArray(networkZones)) {
    throw new RequestError('architecture_data.network_zones must be an array');
  }

  const metadata = isPlainObject(architectureData.metadata) ? architectureData.metadata : {};
  const createdAt = new Date(asString(metadata.created_at, new Date().toISOString()));

  return {
    metadata: {
      company_name: asString(metadata.company_name, 'Untitled Architecture'),
      architecture_type: asString(metadata.architecture_type, 'custom'),
      created_at: Number.isNaN(createdAt.getTime()) ? new Date() : createdAt,
      updated_at: new Date(),
      security_level: parseEnum(metadata.security_level, SECURITY_LEVELS, 'security_level') ?? 'medium',
      description: asString(metadata.description, ''),
    },
    nodes,
    connections: connections ?? [],
    network_zones: networkZones ?? [],
  };
}

function parseTrigger(triggerInfo: unknown) {
  const info = isPlainObject(triggerInfo) ? triggerInfo : {};
  return {
    type: parseEnum(info.trigger_type, TRIGGER_TYPES, 'trigger_type') ?? 'manual_save',
    id: typeof info.trigger_id === 'string' ? info.trigger_id : undefined,
  };
}

/**
 * GET /api/architectures - List a user's architectures
 * Query params: user_id, limit, offset
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = await resolveUserId(searchParams.get('user_id'));
    const { limit, offset } = parsePagination(searchParams);

    await connectToDatabase();
    const architectures = await ArchitectureStorage.find({ user_id: userId })
      .sort({ updated_at: -1 })
      .skip(offset)
      .limit(limit)
      .lean();

    return NextResponse.json({ success: true, data: architectures, count: architectures.length });
  } catch (error) {
    return errorResponse(error, 'Failed to fetch architectures');
  }
}

/**
 * POST /api/architectures - Save a new architecture
 */
export async function POST(request: NextRequest) {
  try {
    const body = await parseJsonObject(request);
    const userId = await resolveUserId(body.user_id);
    const version = toVersionData(requireObject(body.architecture_data, 'architecture_data'));
    const trigger = parseTrigger(body.trigger_info);

    await connectToDatabase();
    const saved = await new ArchitectureStorage({
      user_id: userId,
      architecture_id: `arch_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`,
      current_metadata: {
        company_name: version.metadata.company_name,
        architecture_type: version.metadata.architecture_type,
        security_level: version.metadata.security_level,
        description: version.metadata.description,
      },
      versions: [
        {
          version_name: 'v1.0',
          version_number: 1,
          description: 'Initial version',
          is_current: true,
          ...version,
          trigger_type: trigger.type,
          trigger_id: trigger.id,
        },
      ],
    }).save();

    return NextResponse.json(
      { success: true, data: saved, message: 'Architecture saved successfully' },
      { status: 201 }
    );
  } catch (error) {
    return errorResponse(error, 'Failed to save architecture');
  }
}

/**
 * PUT /api/architectures - Add a new version to an existing architecture
 */
export async function PUT(request: NextRequest) {
  try {
    const body = await parseJsonObject(request);
    const architectureId = parseId(body.architecture_id, 'architecture_id');
    const userId = await resolveUserId(body.user_id);
    const version = toVersionData(requireObject(body.architecture_data, 'architecture_data'));
    const trigger = parseTrigger(body.trigger_info);
    const metadata = isPlainObject(body.metadata) ? body.metadata : {};

    await connectToDatabase();
    const stored = await ArchitectureStorage.findOne({ architecture_id: architectureId, user_id: userId });
    if (!stored) {
      throw new RequestError('Architecture not found', 404);
    }

    stored.addNewVersion(
      {
        ...version,
        version_name: typeof metadata.name === 'string' ? metadata.name : undefined,
        description: typeof metadata.description === 'string' ? metadata.description : undefined,
      },
      trigger.type,
      trigger.id ?? null
    );
    const saved = await stored.save();

    return NextResponse.json({
      success: true,
      data: saved.getCurrentVersion(),
      message: 'Architecture updated successfully',
    });
  } catch (error) {
    return errorResponse(error, 'Failed to update architecture');
  }
}

/**
 * DELETE /api/architectures - Delete an architecture
 * Query params: architecture_id, user_id
 */
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const architectureId = parseId(searchParams.get('architecture_id'), 'architecture_id');
    const userId = await resolveUserId(searchParams.get('user_id'));

    await connectToDatabase();
    const result = await ArchitectureStorage.deleteOne({ architecture_id: architectureId, user_id: userId });
    if (result.deletedCount === 0) {
      throw new RequestError('Architecture not found', 404);
    }

    return NextResponse.json({ success: true, message: 'Architecture deleted successfully' });
  } catch (error) {
    return errorResponse(error, 'Failed to delete architecture');
  }
}
