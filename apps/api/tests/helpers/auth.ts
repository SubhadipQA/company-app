import request from 'supertest';
import type { Express } from 'express';

import type { UserRole } from '@company/shared';

import { env } from '../../src/env.js';

export const ORIGIN = env.APP_URL;

export type Agent = ReturnType<typeof request.agent>;

export function newAgent(app: Express): Agent {
  return request.agent(app);
}

export function withOrigin(req: request.Test): request.Test {
  return req.set('Origin', ORIGIN);
}

export async function login(agent: Agent, email: string, password: string) {
  return withOrigin(agent.post('/api/auth/login')).send({ email, password });
}

export async function changePassword(
  agent: Agent,
  currentPassword: string,
  newPassword: string,
) {
  return withOrigin(agent.post('/api/auth/change-password')).send({
    currentPassword,
    newPassword,
  });
}

const ADMIN_NEW_PASSWORD = 'admin-new-password-1';

export async function adminAgent(app: Express): Promise<Agent> {
  const agent = newAgent(app);
  const loginResponse = await login(agent, env.SEED_ADMIN_EMAIL, env.SEED_ADMIN_PASSWORD);
  if (loginResponse.status !== 200) {
    throw new Error(`Admin login failed: ${loginResponse.status} ${loginResponse.text}`);
  }
  const changeResponse = await changePassword(
    agent,
    env.SEED_ADMIN_PASSWORD,
    ADMIN_NEW_PASSWORD,
  );
  if (changeResponse.status !== 200) {
    throw new Error(`Admin password change failed: ${changeResponse.text}`);
  }
  return agent;
}

let counter = 0;

export interface RoleAgent {
  agent: Agent;
  id: number;
  email: string;
  password: string;
}

export async function createRoleAgent(
  app: Express,
  admin: Agent,
  role: UserRole,
  name: string = role,
): Promise<RoleAgent> {
  const email = `${role}-${Date.now()}-${counter++}@example.com`;
  const initialPassword = 'initial-pass-123';
  const finalPassword = 'final-pass-1234';

  const createResponse = await withOrigin(admin.post('/api/users')).send({
    name,
    email,
    role,
    password: initialPassword,
  });
  if (createResponse.status !== 201) {
    throw new Error(`Failed to create ${role}: ${createResponse.text}`);
  }

  const agent = newAgent(app);
  const loginResponse = await login(agent, email, initialPassword);
  if (loginResponse.status !== 200) {
    throw new Error(`Failed to log in ${role}: ${loginResponse.text}`);
  }
  const changeResponse = await changePassword(agent, initialPassword, finalPassword);
  if (changeResponse.status !== 200) {
    throw new Error(`Failed to change ${role} password: ${changeResponse.text}`);
  }

  return {
    agent,
    id: (createResponse.body as { data: { id: number } }).data.id,
    email,
    password: finalPassword,
  };
}
