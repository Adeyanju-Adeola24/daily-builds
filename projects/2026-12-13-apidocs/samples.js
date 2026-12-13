/* Built-in sample specs so the page is useful the second it loads. */
window.APIDOCS_SAMPLES = {
  openapi3: {
    openapi: '3.0.3',
    info: {
      title: 'Ledger API',
      version: '1.4.0',
      description:
        'Invoicing and payments for small businesses. Every endpoint answers JSON, and errors use the standard problem shape with a title, a status and a detail.'
    },
    servers: [{ url: 'https://api.ledger.example.com/v1' }],
    tags: [
      { name: 'invoices', description: 'Create, read and void invoices.' },
      { name: 'payments', description: 'Record money against an invoice.' },
      { name: 'customers', description: 'Who the invoice is for.' },
      { name: 'operations', description: 'Service health.' }
    ],
    security: [{ bearerAuth: [] }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'The access token issued by the login endpoint. Send it as Authorization: Bearer <token>.'
        },
        partnerKey: {
          type: 'apiKey',
          in: 'header',
          name: 'X-Partner-Key',
          description: 'Server-side key for partner integrations that skip the login step.'
        }
      },
      schemas: {
        Invoice: {
          type: 'object',
          required: ['id', 'number', 'customerId', 'total', 'currency', 'status'],
          properties: {
            id: { type: 'string', example: 'inv_8f2a19' },
            number: { type: 'string', example: 'INV-2026-0042' },
            customerId: { type: 'string', example: 'cus_1a20' },
            total: { type: 'number', format: 'decimal', example: 12500.5 },
            currency: {
              type: 'string',
              enum: ['NGN', 'USD', 'GBP'],
              default: 'NGN',
              description: 'ISO 4217 currency code.'
            },
            status: {
              type: 'string',
              enum: ['draft', 'sent', 'paid', 'void'],
              default: 'draft',
              description: 'Where the invoice sits in its life.'
            },
            dueDate: { type: 'string', format: 'date', description: 'The day the invoice falls due.' },
            customer: { $ref: '#/components/schemas/Customer' },
            lines: {
              type: 'array',
              description: 'The line items on the invoice.',
              items: { $ref: '#/components/schemas/LineItem' }
            },
            meta: {
              type: 'object',
              description: 'Where the invoice came from.',
              properties: {
                source: { type: 'string', enum: ['web', 'pos', 'manual'], default: 'web' },
                notes: { type: 'string', description: 'An internal note, never shown to the customer.' }
              }
            }
          }
        },
        Customer: {
          type: 'object',
          required: ['id', 'name'],
          properties: {
            id: { type: 'string', example: 'cus_1a20' },
            name: { type: 'string', example: 'Ada Lovelace' },
            email: { type: 'string', format: 'email', example: 'ada@example.com' },
            address: { $ref: '#/components/schemas/Address' }
          }
        },
        Address: {
          type: 'object',
          properties: {
            street: { type: 'string', example: '12 Awolowo Road' },
            city: { type: 'string', example: 'Ikeja' },
            state: { type: 'string', example: 'Lagos' },
            country: { type: 'string', default: 'NG' }
          }
        },
        LineItem: {
          type: 'object',
          required: ['description', 'quantity', 'unitPrice'],
          properties: {
            description: { type: 'string', example: 'Design sprint' },
            quantity: { type: 'integer', minimum: 1, example: 2 },
            unitPrice: { type: 'number', format: 'decimal', example: 5000 },
            tax: { type: 'number', format: 'decimal', default: 0 }
          }
        },
        Payment: {
          type: 'object',
          required: ['id', 'amount', 'method'],
          properties: {
            id: { type: 'string', example: 'pay_5512' },
            amount: { type: 'number', format: 'decimal', example: 12500.5 },
            method: { type: 'string', enum: ['card', 'bank_transfer', 'cash'], default: 'bank_transfer' },
            receivedAt: { type: 'string', format: 'date-time' },
            invoice: { $ref: '#/components/schemas/Invoice' }
          }
        },
        Problem: {
          type: 'object',
          required: ['title', 'status'],
          properties: {
            title: { type: 'string', example: 'Not found' },
            status: { type: 'integer', example: 404 },
            detail: { type: 'string', description: 'What went wrong, in one sentence.' }
          }
        }
      }
    },
    paths: {
      '/invoices': {
        get: {
          tags: ['invoices'],
          summary: 'List invoices',
          description: 'Returns a page of invoices, newest first. Results are cached for thirty seconds.',
          operationId: 'listInvoices',
          parameters: [
            {
              name: 'limit',
              in: 'query',
              description: 'How many invoices to return in one page.',
              required: false,
              schema: { type: 'integer', default: 20, minimum: 1, maximum: 100 }
            },
            {
              name: 'status',
              in: 'query',
              description: 'Only invoices in this state.',
              schema: { type: 'string', enum: ['draft', 'sent', 'paid', 'void'] }
            },
            {
              name: 'X-Request-Id',
              in: 'header',
              description: 'Your correlation id, echoed back in the response headers.',
              schema: { type: 'string' }
            }
          ],
          responses: {
            '200': {
              description: 'A page of invoices.',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      data: { type: 'array', items: { $ref: '#/components/schemas/Invoice' } },
                      nextCursor: { type: 'string', nullable: true, description: 'Pass this back as cursor for the next page.' }
                    }
                  }
                }
              }
            },
            '400': {
              description: 'The query was rejected.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Problem' } } }
            }
          }
        },
        post: {
          tags: ['invoices'],
          summary: 'Create an invoice',
          description: 'Creates a draft invoice. The invoice number is assigned by the server, not by you.',
          operationId: 'createInvoice',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/Invoice' },
                example: {
                  customerId: 'cus_1a20',
                  currency: 'NGN',
                  lines: [{ description: 'Design sprint', quantity: 2, unitPrice: 5000 }]
                }
              }
            }
          },
          responses: {
            '201': {
              description: 'The invoice was created.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Invoice' } } }
            },
            '422': {
              description: 'The invoice failed validation.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Problem' } } }
            }
          }
        }
      },
      '/invoices/{invoiceId}': {
        parameters: [
          {
            name: 'invoiceId',
            in: 'path',
            required: true,
            description: 'The invoice id.',
            schema: { type: 'string', example: 'inv_8f2a19' }
          }
        ],
        get: {
          tags: ['invoices'],
          summary: 'Fetch one invoice',
          description: 'Returns a single invoice with its lines and the customer it belongs to.',
          operationId: 'getInvoice',
          responses: {
            '200': {
              description: 'The invoice.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Invoice' } } }
            },
            '404': {
              description: 'No invoice with that id.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Problem' } } }
            }
          }
        },
        patch: {
          tags: ['invoices'],
          summary: 'Update an invoice',
          description: 'Updates the mutable fields of a draft invoice. A paid invoice can no longer be edited.',
          operationId: 'updateInvoice',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['currency'],
                  properties: {
                    currency: { type: 'string', enum: ['NGN', 'USD', 'GBP'], default: 'NGN' },
                    dueDate: { type: 'string', format: 'date' },
                    notes: { type: 'string', description: 'Internal note, never shown to the customer.' }
                  }
                }
              }
            }
          },
          responses: {
            '200': {
              description: 'The updated invoice.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Invoice' } } }
            },
            '409': {
              description: 'The invoice is no longer editable.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Problem' } } }
            }
          }
        },
        delete: {
          tags: ['invoices'],
          summary: 'Void an invoice',
          description: 'Voids an invoice. The record is kept for the audit trail but stops counting towards revenue.',
          operationId: 'voidInvoice',
          responses: {
            '204': { description: 'The invoice was voided.' },
            '409': {
              description: 'The invoice already has payments against it.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Problem' } } }
            }
          }
        }
      },
      '/invoices/{invoiceId}/payments': {
        post: {
          tags: ['payments'],
          summary: 'Record a payment',
          description: 'Records a payment against an invoice and moves the invoice to paid once the balance reaches zero.',
          operationId: 'recordPayment',
          parameters: [
            {
              name: 'invoiceId',
              in: 'path',
              required: true,
              description: 'The invoice the money belongs to.',
              schema: { type: 'string', example: 'inv_8f2a19' }
            }
          ],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/Payment' },
                example: { amount: 12500.5, method: 'bank_transfer' }
              }
            }
          },
          responses: {
            '201': {
              description: 'The payment was recorded.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Payment' } } }
            },
            '409': {
              description: 'The invoice is already settled.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Problem' } } }
            }
          }
        }
      },
      '/customers': {
        get: {
          tags: ['customers'],
          summary: 'List customers',
          description: 'Returns every customer, newest first.',
          operationId: 'listCustomers',
          parameters: [
            {
              name: 'search',
              in: 'query',
              description: 'Match the customer name or email.',
              schema: { type: 'string' }
            }
          ],
          responses: {
            '200': {
              description: 'The customer list.',
              content: {
                'application/json': {
                  schema: { type: 'array', items: { $ref: '#/components/schemas/Customer' } }
                }
              }
            }
          }
        }
      },
      '/customers/{customerId}': {
        get: {
          tags: ['customers'],
          summary: 'Fetch one customer',
          description: 'Returns a customer record and the invoices raised for them.',
          operationId: 'getCustomer',
          parameters: [
            {
              name: 'customerId',
              in: 'path',
              required: true,
              description: 'The customer id.',
              schema: { type: 'string', example: 'cus_1a20' }
            }
          ],
          responses: {
            '200': {
              description: 'The customer.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Customer' } } }
            },
            '404': {
              description: 'No customer with that id.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Problem' } } }
            }
          }
        }
      },
      '/payments': {
        get: {
          tags: ['payments'],
          summary: 'List payments',
          description: 'Returns payments across every invoice.',
          operationId: 'listPayments',
          parameters: [
            {
              name: 'invoiceId',
              in: 'query',
              description: 'Only payments for this invoice.',
              schema: { type: 'string', example: 'inv_8f2a19' }
            }
          ],
          responses: {
            '200': {
              description: 'The payment list.',
              content: {
                'application/json': {
                  schema: { type: 'array', items: { $ref: '#/components/schemas/Payment' } }
                }
              }
            }
          }
        }
      },
      '/health': {
        get: {
          tags: ['operations'],
          summary: 'Health check',
          description: 'Returns the state of the service and its database. No authentication needed.',
          operationId: 'health',
          security: [],
          responses: {
            '200': {
              description: 'The service is healthy.',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      status: { type: 'string', enum: ['ok', 'degraded'], default: 'ok' },
                      database: { type: 'boolean', default: true }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  },

  swagger2: {
    swagger: '2.0',
    info: {
      title: 'Task Queue API',
      version: '2.1.0',
      description:
        'The queue behind the store assistant: workers pull jobs, report progress and report failures. Written in Swagger 2.0 on purpose, so you can see how the same tool reads the older format.'
    },
    host: 'tasks.example.com',
    basePath: '/v2',
    schemes: ['https'],
    consumes: ['application/json'],
    produces: ['application/json'],
    securityDefinitions: {
      apiKey: {
        type: 'apiKey',
        name: 'X-API-Key',
        in: 'header',
        description: 'The partner key from the partner console.'
      }
    },
    security: [{ apiKey: [] }],
    definitions: {
      Task: {
        type: 'object',
        required: ['id', 'title'],
        properties: {
          id: { type: 'string', example: 'task_77' },
          title: { type: 'string', example: 'Restock shelves' },
          status: { type: 'string', enum: ['queued', 'running', 'done', 'failed'], default: 'queued' },
          attempts: { type: 'integer', format: 'int32', default: 0 },
          payload: {
            type: 'object',
            properties: {
              store: { type: 'string', example: 'Ikeja' },
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    sku: { type: 'string', example: 'SKU-22' },
                    qty: { type: 'integer', default: 1 }
                  }
                }
              }
            }
          },
          error: { type: 'string', description: 'Why the task failed, when it did.' }
        }
      },
      TaskCreated: {
        type: 'object',
        properties: {
          id: { type: 'string', example: 'task_78' },
          queuedAt: { type: 'string', format: 'date-time' }
        }
      },
      Error: {
        type: 'object',
        required: ['message'],
        properties: {
          message: { type: 'string', example: 'Task not found' },
          code: { type: 'integer', format: 'int32', example: 404 }
        }
      }
    },
    paths: {
      '/tasks': {
        get: {
          tags: ['tasks'],
          summary: 'List tasks',
          description: 'Returns the tasks in the queue.',
          operationId: 'listTasks',
          parameters: [
            {
              name: 'status',
              in: 'query',
              description: 'Only tasks in this state.',
              required: false,
              type: 'string',
              enum: ['queued', 'running', 'done', 'failed']
            }
          ],
          responses: {
            '200': {
              description: 'The task list.',
              schema: { type: 'array', items: { $ref: '#/definitions/Task' } }
            }
          }
        },
        post: {
          tags: ['tasks'],
          summary: 'Queue a task',
          description: 'Adds a task to the queue for the next worker to pick up.',
          operationId: 'createTask',
          parameters: [
            {
              name: 'body',
              in: 'body',
              required: true,
              description: 'The task to queue.',
              schema: { $ref: '#/definitions/Task' }
            }
          ],
          responses: {
            '201': {
              description: 'The task was queued.',
              schema: { $ref: '#/definitions/TaskCreated' }
            },
            '400': {
              description: 'The task was rejected.',
              schema: { $ref: '#/definitions/Error' }
            }
          }
        }
      },
      '/tasks/{taskId}': {
        get: {
          tags: ['tasks'],
          summary: 'Fetch one task',
          description: 'Returns a single task and its payload.',
          operationId: 'getTask',
          parameters: [
            {
              name: 'taskId',
              in: 'path',
              required: true,
              description: 'The task id.',
              type: 'string'
            }
          ],
          responses: {
            '200': {
              description: 'The task.',
              schema: { $ref: '#/definitions/Task' }
            },
            '404': {
              description: 'No task with that id.',
              schema: { $ref: '#/definitions/Error' }
            }
          }
        }
      },
      '/stats': {
        get: {
          tags: ['operations'],
          summary: 'Queue statistics',
          description: 'Counts of the tasks in each state. Open to anyone.',
          operationId: 'queueStats',
          security: [],
          responses: {
            '200': {
              description: 'The counts.',
              schema: {
                type: 'object',
                properties: {
                  queued: { type: 'integer', format: 'int32', default: 0 },
                  running: { type: 'integer', format: 'int32', default: 0 }
                }
              }
            }
          }
        }
      }
    }
  }
};
