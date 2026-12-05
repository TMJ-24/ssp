import 'server-only';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { config, storeMode } from '@/lib/config';
import { newRequestId, type RequestStore, type ServiceRequest } from './types';

// ---------- In-memory (local dev) ----------
const g = globalThis as unknown as { __spRequests?: Map<string, ServiceRequest[]> };
const mem = (g.__spRequests ??= new Map<string, ServiceRequest[]>());

const memoryStore: RequestStore = {
  async list(userId) {
    return [...(mem.get(userId) ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  async get(userId, id) {
    return mem.get(userId)?.find((r) => r.id === id);
  },
  async create(userId, input) {
    const now = new Date().toISOString();
    const r: ServiceRequest = { userId, id: newRequestId(), status: 'submitted', createdAt: now, updatedAt: now, ...input };
    mem.set(userId, [...(mem.get(userId) ?? []), r]);
    return r;
  },
  async setStatus(userId, id, status) {
    const r = mem.get(userId)?.find((x) => x.id === id);
    if (r) Object.assign(r, { status, updatedAt: new Date().toISOString() });
    return r;
  },
};

// ---------- DynamoDB (pk: userId, sk: id) ----------
let doc: DynamoDBDocumentClient | undefined;
const ddb = () =>
  (doc ??= DynamoDBDocumentClient.from(new DynamoDBClient({ region: config.region }), {
    marshallOptions: { removeUndefinedValues: true },
  }));
const TableName = () => config.requestsTable;

const dynamoStore: RequestStore = {
  async list(userId) {
    const out: ServiceRequest[] = [];
    let ExclusiveStartKey: Record<string, unknown> | undefined;
    do {
      const res = await ddb().send(
        new QueryCommand({
          TableName: TableName(),
          KeyConditionExpression: 'userId = :u',
          ExpressionAttributeValues: { ':u': userId },
          ScanIndexForward: false,
          ExclusiveStartKey,
        }),
      );
      out.push(...((res.Items as ServiceRequest[]) ?? []));
      ExclusiveStartKey = res.LastEvaluatedKey;
    } while (ExclusiveStartKey && out.length < 500);
    return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  async get(userId, id) {
    const res = await ddb().send(new GetCommand({ TableName: TableName(), Key: { userId, id } }));
    return res.Item as ServiceRequest | undefined;
  },
  async create(userId, input) {
    const now = new Date().toISOString();
    const r: ServiceRequest = { userId, id: newRequestId(), status: 'submitted', createdAt: now, updatedAt: now, ...input };
    await ddb().send(
      new PutCommand({ TableName: TableName(), Item: r, ConditionExpression: 'attribute_not_exists(id)' }),
    );
    return r;
  },
  async setStatus(userId, id, status) {
    try {
      const res = await ddb().send(
        new UpdateCommand({
          TableName: TableName(),
          Key: { userId, id },
          UpdateExpression: 'SET #s = :s, updatedAt = :t',
          ConditionExpression: 'attribute_exists(id)',
          ExpressionAttributeNames: { '#s': 'status' },
          ExpressionAttributeValues: { ':s': status, ':t': new Date().toISOString() },
          ReturnValues: 'ALL_NEW',
        }),
      );
      return res.Attributes as ServiceRequest;
    } catch (e) {
      if ((e as { name?: string }).name === 'ConditionalCheckFailedException') return undefined;
      throw e;
    }
  },
};

export const getRequestStore = (): RequestStore => (storeMode() === 'dynamodb' ? dynamoStore : memoryStore);
