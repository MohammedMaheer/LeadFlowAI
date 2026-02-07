import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private client: OpenAI | null = null;
  private model: string;
  private isConfigured = false;

  constructor(private configService: ConfigService) {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    const baseURL = this.configService.get<string>('AI_BASE_URL');

    if (!apiKey) {
      this.logger.warn(
        'OpenAI API key not configured. AI features will return graceful fallbacks. ' +
        'Set OPENAI_API_KEY in your environment to enable AI features.'
      );
      this.isConfigured = false;
    } else {
      this.client = new OpenAI({
        apiKey,
        ...(baseURL && { baseURL }),
      });
      this.isConfigured = true;
      this.logger.log('OpenAI client initialized successfully');
    }

    this.model = this.configService.get<string>('OPENAI_MODEL') || 'gpt-4o-mini';
  }

  /**
   * Check if AI service is properly configured
   */
  isAvailable(): boolean {
    return this.isConfigured && this.client !== null;
  }

  async complete(options: {
    systemPrompt: string;
    userPrompt: string;
    temperature?: number;
    maxTokens?: number;
    responseFormat?: 'text' | 'json';
  }): Promise<string> {
    const { systemPrompt, userPrompt, temperature = 0.7, maxTokens = 2000, responseFormat = 'text' } = options;

    // Return graceful fallback if AI is not configured
    if (!this.isAvailable()) {
      this.logger.warn('AI completion requested but service is not configured');
      if (responseFormat === 'json') {
        return JSON.stringify({ 
          error: 'AI service not configured',
          message: 'Please configure OPENAI_API_KEY to enable AI features',
          fallback: true 
        });
      }
      return 'AI features are not available. Please configure your OpenAI API key.';
    }

    try {
      const completion = await this.client!.chat.completions.create({
        model: this.model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature,
        max_tokens: maxTokens,
        ...(responseFormat === 'json' && { response_format: { type: 'json_object' } }),
      });

      return completion.choices[0]?.message?.content || '';
    } catch (error) {
      this.logger.error('AI completion error:', error);
      throw new Error('AI service temporarily unavailable');
    }
  }

  async parseJsonResponse<T>(response: string): Promise<T | null> {
    try {
      // Try to extract JSON from response
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
      return null;
    } catch {
      return null;
    }
  }

  getModel(): string {
    return this.model;
  }
}
