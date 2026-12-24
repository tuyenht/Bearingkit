import type { Product } from './products';
import type { Session } from './session';

export const sessions = new Map<string, Session>();
export const products = new Map<string, Product>();
