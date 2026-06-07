import { z } from 'zod';
import xss from 'xss';

// Helper to sanitize string inputs automatically
const sanitizedString = z.string().transform((val) => xss(val));

// --- Reusable Zod Schemas ---
export const InvoiceItemSchema = z.object({
  productId: z.string().cuid('Invalid product ID format'),
  quantity: z.number().int().positive('Quantity must be greater than zero'),
  pricePerItem: z.number().positive(),
  batchUsage: z.any().optional(), // For internal usage passed down if needed
});

export const CreateInvoiceSchema = z.object({
  partyId: z.string().cuid('Invalid party format'),
  isInterState: z.boolean().default(false),
  paymentMode: z.enum(['CASH', 'CREDIT', 'BANK_TRANSFER', 'UPI', 'CARD', 'CHEQUE']).default('CASH'),
  notes: sanitizedString.optional(),
  items: z.array(InvoiceItemSchema).min(1, 'Invoice must have at least one item'),
});

export const QueryParamsSchema = z.object({
  q: sanitizedString.optional(),
  start: z.string().datetime().optional(),
  end: z.string().datetime().optional(),
});

// Adding schema for Purchases Based on Invoice Structure
export const PurchaseItemSchema = z.object({
  productId: z.string().cuid('Invalid product ID format'),
  quantity: z.number().int().positive('Quantity must be greater than zero'),
  pricePerItem: z.number().positive(),
  expiryDate: z.string().datetime().optional(),
  batchNumber: sanitizedString.optional(),
});

export const CreatePurchaseSchema = z.object({
  partyId: z.string().cuid('Invalid supplier format'),
  isInterState: z.boolean().default(false),
  paymentMode: z.enum(['CASH', 'CREDIT', 'BANK_TRANSFER', 'UPI', 'CARD', 'CHEQUE']).default('CASH'),
  notes: sanitizedString.optional(),
  invoiceNumber: sanitizedString.optional(),
  items: z.array(PurchaseItemSchema).min(1, 'Purchase must have at least one item'),
});
