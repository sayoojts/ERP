import { z } from 'zod';
import { insertLeaveSchema, insertSystemSettingsSchema, insertInvoiceSchema, insertInvoiceSettingsSchema, loginSchema, createEmployeeSchema, leaves, users, systemSettings, payslips, salaryRevisions, policies, invoices, invoiceItems, invoiceSettings } from './schema';

export const errorSchemas = {
  validation: z.object({
    message: z.string(),
    field: z.string().optional(),
  }),
  notFound: z.object({
    message: z.string(),
  }),
  internal: z.object({
    message: z.string(),
  }),
  unauthorized: z.object({
    message: z.string(),
  }),
};

export const api = {
  auth: {
    login: {
      method: 'POST' as const,
      path: '/api/auth/login' as const,
      input: loginSchema,
      responses: {
        200: z.custom<typeof users.$inferSelect>(),
        401: errorSchemas.unauthorized,
      },
    },
    logout: {
      method: 'POST' as const,
      path: '/api/auth/logout' as const,
      responses: {
        200: z.object({ message: z.string() }),
      },
    },
    user: {
      method: 'GET' as const,
      path: '/api/auth/user' as const,
      responses: {
        200: z.custom<typeof users.$inferSelect>(),
        401: errorSchemas.unauthorized,
      },
    },
  },
  users: {
    list: {
      method: 'GET' as const,
      path: '/api/users' as const,
      responses: {
        200: z.array(z.custom<typeof users.$inferSelect>()),
        403: errorSchemas.unauthorized,
      },
    },
    create: {
      method: 'POST' as const,
      path: '/api/users' as const,
      input: createEmployeeSchema,
      responses: {
        201: z.custom<typeof users.$inferSelect>(),
        400: errorSchemas.validation,
        403: errorSchemas.unauthorized,
      },
    },
    update: {
      method: 'PATCH' as const,
      path: '/api/users/:id' as const,
      input: z.object({
        isAdmin: z.boolean().optional(),
        paidLeaveBalance: z.number().optional(),
        floatingLeaveBalance: z.number().optional(),
        employeeId: z.string().optional(),
        firstName: z.string().optional(),
        lastName: z.string().optional(),
        email: z.string().optional(),
        dateOfJoining: z.string().optional(),
        designation: z.string().optional(),
        department: z.string().optional(),
        uan: z.string().optional(),
      }),
      responses: {
        200: z.custom<typeof users.$inferSelect>(),
        404: errorSchemas.notFound,
        403: errorSchemas.unauthorized,
      },
    },
    delete: {
      method: 'DELETE' as const,
      path: '/api/users/:id' as const,
      responses: {
        204: z.void(),
        403: errorSchemas.unauthorized,
        404: errorSchemas.notFound,
      },
    },
  },
  account: {
    update: {
      method: 'PATCH' as const,
      path: '/api/account' as const,
      input: z.object({
        firstName: z.string().min(1).optional(),
        lastName: z.string().min(1).optional(),
        currentPassword: z.string().optional(),
        newPassword: z.string().min(6).optional(),
      }),
      responses: {
        200: z.custom<typeof users.$inferSelect>(),
        400: errorSchemas.validation,
      },
    },
  },
  leaves: {
    list: {
      method: 'GET' as const,
      path: '/api/leaves' as const,
      input: z.object({
        userId: z.string().optional(),
      }).optional(),
      responses: {
        200: z.array(z.custom<typeof leaves.$inferSelect & { user?: typeof users.$inferSelect }>()),
      },
    },
    create: {
      method: 'POST' as const,
      path: '/api/leaves' as const,
      input: insertLeaveSchema,
      responses: {
        201: z.custom<typeof leaves.$inferSelect>(),
        400: errorSchemas.validation,
      },
    },
    delete: {
      method: 'DELETE' as const,
      path: '/api/leaves/:id' as const,
      responses: {
        204: z.void(),
        404: errorSchemas.notFound,
      },
    },
  },
  payslips: {
    list: {
      method: 'GET' as const,
      path: '/api/payslips' as const,
      responses: {
        200: z.array(z.custom<typeof payslips.$inferSelect>()),
      },
    },
    upload: {
      method: 'POST' as const,
      path: '/api/payslips' as const,
      responses: {
        201: z.custom<typeof payslips.$inferSelect>(),
        400: errorSchemas.validation,
      },
    },
    download: {
      method: 'GET' as const,
      path: '/api/payslips/:id/download' as const,
      responses: {
        200: z.any(),
        404: errorSchemas.notFound,
      },
    },
    delete: {
      method: 'DELETE' as const,
      path: '/api/payslips/:id' as const,
      responses: {
        204: z.void(),
        404: errorSchemas.notFound,
      },
    },
  },
  salaryRevisions: {
    list: {
      method: 'GET' as const,
      path: '/api/salary-revisions' as const,
      responses: {
        200: z.array(z.custom<typeof salaryRevisions.$inferSelect>()),
      },
    },
    upload: {
      method: 'POST' as const,
      path: '/api/salary-revisions' as const,
      responses: {
        201: z.custom<typeof salaryRevisions.$inferSelect>(),
        400: errorSchemas.validation,
      },
    },
    download: {
      method: 'GET' as const,
      path: '/api/salary-revisions/:id/download' as const,
      responses: {
        200: z.any(),
        404: errorSchemas.notFound,
      },
    },
    delete: {
      method: 'DELETE' as const,
      path: '/api/salary-revisions/:id' as const,
      responses: {
        204: z.void(),
        404: errorSchemas.notFound,
      },
    },
  },
  policies: {
    list: {
      method: 'GET' as const,
      path: '/api/policies' as const,
      responses: {
        200: z.array(z.custom<typeof policies.$inferSelect>()),
      },
    },
    upload: {
      method: 'POST' as const,
      path: '/api/policies' as const,
      responses: {
        201: z.custom<typeof policies.$inferSelect>(),
        400: errorSchemas.validation,
      },
    },
    download: {
      method: 'GET' as const,
      path: '/api/policies/:id/download' as const,
      responses: {
        200: z.any(),
        404: errorSchemas.notFound,
      },
    },
    delete: {
      method: 'DELETE' as const,
      path: '/api/policies/:id' as const,
      responses: {
        204: z.void(),
        404: errorSchemas.notFound,
      },
    },
  },
  invoices: {
    list: {
      method: 'GET' as const,
      path: '/api/invoices' as const,
      responses: {
        200: z.array(z.custom<typeof invoices.$inferSelect>()),
      },
    },
    get: {
      method: 'GET' as const,
      path: '/api/invoices/:id' as const,
      responses: {
        200: z.custom<typeof invoices.$inferSelect & { items: (typeof invoiceItems.$inferSelect)[] }>(),
        404: errorSchemas.notFound,
      },
    },
    create: {
      method: 'POST' as const,
      path: '/api/invoices' as const,
      input: insertInvoiceSchema,
      responses: {
        201: z.custom<typeof invoices.$inferSelect>(),
        400: errorSchemas.validation,
      },
    },
    update: {
      method: 'PATCH' as const,
      path: '/api/invoices/:id' as const,
      input: insertInvoiceSchema.partial(),
      responses: {
        200: z.custom<typeof invoices.$inferSelect>(),
        400: errorSchemas.validation,
        404: errorSchemas.notFound,
      },
    },
    delete: {
      method: 'DELETE' as const,
      path: '/api/invoices/:id' as const,
      responses: {
        204: z.void(),
        404: errorSchemas.notFound,
      },
    },
  },
  invoiceSettings: {
    get: {
      method: 'GET' as const,
      path: '/api/invoice-settings' as const,
      responses: {
        200: z.custom<typeof invoiceSettings.$inferSelect>(),
      },
    },
    update: {
      method: 'PUT' as const,
      path: '/api/invoice-settings' as const,
      input: insertInvoiceSettingsSchema,
      responses: {
        200: z.custom<typeof invoiceSettings.$inferSelect>(),
        403: errorSchemas.unauthorized,
      },
    },
  },
  invoiceLastNotes: {
    get: {
      method: 'GET' as const,
      path: '/api/invoices/last-notes-terms' as const,
      responses: {
        200: z.object({ notes: z.string().nullable(), terms: z.string().nullable() }),
      },
    },
  },
  settings: {
    get: {
      method: 'GET' as const,
      path: '/api/settings' as const,
      responses: {
        200: z.custom<typeof systemSettings.$inferSelect>(),
      },
    },
    update: {
      method: 'PUT' as const,
      path: '/api/settings' as const,
      input: insertSystemSettingsSchema,
      responses: {
        200: z.custom<typeof systemSettings.$inferSelect>(),
        403: errorSchemas.unauthorized,
      },
    },
  },
};

export function buildUrl(path: string, params?: Record<string, string | number>): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, String(value));
      }
    });
  }
  return url;
}
