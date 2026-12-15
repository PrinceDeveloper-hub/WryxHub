import type { ChatMessage } from '../types';

/**
 * Bump this when you want existing browsers to receive a new starter thread.
 * The version is stored with the workspace, so the thread is added only once.
 */
export const STUDY_STARTER_SEED_VERSION = 1;

/**
 * Starter conversation for the Study zone. It is empty now that demo users and
 * demo messages are removed from the app.
 */
export const STUDY_STARTER_MESSAGES: ChatMessage[] = [];
