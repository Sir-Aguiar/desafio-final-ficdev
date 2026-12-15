export class ApplicationError extends Error {
  static prismaErrorToHttpStatus(code: string): number {
    switch (code) {
      case 'P2002':
      case 'P2003':
      case 'P2034':
        return 409;
      case 'P2025':
        return 404;
      default:
        return 500;
    }
  }

  constructor(
    readonly status: number,
    message: string,
    cause?: unknown,
  ) {
    super(message, { cause });
    this.name = 'ApplicationError';
  }
}
