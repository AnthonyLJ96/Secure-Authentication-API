export class ResponseUtil {
  static success<T>(data: T, message = 'Operation successful') {
    return {
      message,
      data,
      success: true,
    };
  }

  static successWithMeta<T>(
    data: T,
    meta: any,
    message = 'Operation successful',
  ) {
    return {
      message,
      data,
      meta,
      success: true,
    };
  }

  static error(message: string, code?: string) {
    return {
      message,
      data: null,
      success: false,
      error: code,
      timestamp: new Date().toISOString(),
    };
  }
}
