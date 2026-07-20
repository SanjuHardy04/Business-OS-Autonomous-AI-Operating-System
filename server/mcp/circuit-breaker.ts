import { logger } from '../observability/logger';

export type CircuitState = 'CLOSED' | 'HALF_OPEN' | 'OPEN';

export interface CircuitBreakerConfig {
  failureThreshold: number;
  resetTimeoutMs: number;
  halfOpenMaxCalls: number;
}

const DEFAULT_CONFIG: CircuitBreakerConfig = {
  failureThreshold: 5,
  resetTimeoutMs: 30000,
  halfOpenMaxCalls: 1,
};

export class CircuitBreaker {
  private state: CircuitState = 'CLOSED';
  private failures = 0;
  private lastFailureTime = 0;
  private halfOpenCalls = 0;
  private config: CircuitBreakerConfig;

  constructor(config?: Partial<CircuitBreakerConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  getState(): CircuitState {
    return this.state;
  }

  async call<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === 'OPEN') {
      if (Date.now() - this.lastFailureTime >= this.config.resetTimeoutMs) {
        this.state = 'HALF_OPEN';
        this.halfOpenCalls = 0;
        logger.info('CIRCUIT_BREAKER', `Transitioned to HALF_OPEN after reset timeout`);
      } else {
        throw new Error(`Circuit breaker is OPEN — call rejected (failures: ${this.failures})`);
      }
    }

    if (this.state === 'HALF_OPEN') {
      if (this.halfOpenCalls >= this.config.halfOpenMaxCalls) {
        throw new Error(`Circuit breaker is HALF_OPEN — max probe calls (${this.config.halfOpenMaxCalls}) reached`);
      }
      this.halfOpenCalls++;
    }

    try {
      const result = await fn();
      this.recordSuccess();
      return result;
    } catch (err) {
      this.recordFailure();
      throw err;
    }
  }

  recordSuccess(): void {
    if (this.state === 'HALF_OPEN') {
      this.state = 'CLOSED';
      this.failures = 0;
      this.halfOpenCalls = 0;
      logger.info('CIRCUIT_BREAKER', 'Transitioned to CLOSED after successful probe');
    }
    this.failures = 0;
  }

  recordFailure(): void {
    this.failures++;
    this.lastFailureTime = Date.now();

    if (this.state === 'HALF_OPEN') {
      this.state = 'OPEN';
      logger.warn('CIRCUIT_BREAKER', `Transitioned to OPEN after HALF_OPEN failure (failures: ${this.failures})`);
    } else if (this.failures >= this.config.failureThreshold) {
      this.state = 'OPEN';
      logger.warn('CIRCUIT_BREAKER', `Transitioned to OPEN after ${this.failures} consecutive failures`);
    }
  }

  reset(): void {
    this.state = 'CLOSED';
    this.failures = 0;
    this.lastFailureTime = 0;
    this.halfOpenCalls = 0;
  }

  getStats(): { state: CircuitState; failures: number; lastFailureTime: number } {
    return {
      state: this.getState(),
      failures: this.failures,
      lastFailureTime: this.lastFailureTime,
    };
  }
}
