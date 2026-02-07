import { Injectable } from '@nestjs/common';

/**
 * Deep Link Service - Generates links to open native apps with pre-filled messages
 * 
 * This is the KEY to human-in-the-loop automation:
 * - AI generates the message
 * - User clicks a link to open their app
 * - Message is pre-filled
 * - User sends manually
 */
@Injectable()
export class DeepLinkService {
  /**
   * Generate WhatsApp deep link
   * Opens WhatsApp with pre-filled message
   */
  generateWhatsAppLink(phone: string, message: string): string {
    // Clean phone number (remove spaces, dashes, etc.)
    const cleanPhone = phone.replace(/[\s\-()]/g, '');
    const encodedMessage = encodeURIComponent(message);
    
    // wa.me format works on both mobile and desktop
    return `https://wa.me/${cleanPhone}?text=${encodedMessage}`;
  }

  /**
   * Generate LinkedIn message deep link
   * Opens LinkedIn messaging (limited functionality)
   */
  generateLinkedInLink(profileUrl: string): string {
    // LinkedIn doesn't support pre-filled messages via URL
    // We can only link to the profile or messaging page
    if (profileUrl.includes('/in/')) {
      // Extract username and create messaging link
      const match = profileUrl.match(/linkedin\.com\/in\/([^/?]+)/);
      if (match) {
        return `https://www.linkedin.com/messaging/compose/?recipient=${match[1]}`;
      }
    }
    return profileUrl;
  }

  /**
   * Generate Email deep link (mailto:)
   * Opens default email client with pre-filled content
   */
  generateEmailLink(email: string, subject: string, body: string): string {
    const encodedSubject = encodeURIComponent(subject);
    const encodedBody = encodeURIComponent(body);
    return `mailto:${email}?subject=${encodedSubject}&body=${encodedBody}`;
  }

  /**
   * Generate SMS deep link
   * Opens SMS app with pre-filled message
   */
  generateSMSLink(phone: string, message: string): string {
    const cleanPhone = phone.replace(/[\s\-()]/g, '');
    const encodedMessage = encodeURIComponent(message);
    
    // Different formats for iOS and Android
    // Using the more universal sms: format
    return `sms:${cleanPhone}?body=${encodedMessage}`;
  }

  /**
   * Generate deep link based on channel
   */
  generateDeepLink(
    channel: 'whatsapp' | 'linkedin' | 'email' | 'sms',
    recipient: string,
    message: string,
    options?: { subject?: string }
  ): { url: string; instructions: string } {
    let url: string;
    let instructions: string;

    switch (channel) {
      case 'whatsapp':
        url = this.generateWhatsAppLink(recipient, message);
        instructions = 'Tap to open WhatsApp. The message will be pre-filled. Review and send.';
        break;

      case 'linkedin':
        url = this.generateLinkedInLink(recipient);
        instructions = 'Tap to open LinkedIn messaging. Copy the message below and paste it.';
        break;

      case 'email':
        url = this.generateEmailLink(recipient, options?.subject || '', message);
        instructions = 'Tap to open your email app. The message will be pre-filled. Review and send.';
        break;

      case 'sms':
        url = this.generateSMSLink(recipient, message);
        instructions = 'Tap to open Messages. The text will be pre-filled. Review and send.';
        break;

      default:
        throw new Error(`Unsupported channel: ${channel}`);
    }

    return { url, instructions };
  }

  /**
   * Get platform-specific deep link
   * Useful for mobile apps that need different handling
   */
  getPlatformDeepLink(
    platform: 'ios' | 'android' | 'web',
    channel: string,
    recipient: string,
    message: string
  ): string {
    // For now, use universal links
    // Can be extended for platform-specific handling
    return this.generateDeepLink(channel as any, recipient, message).url;
  }
}
