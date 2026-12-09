import * as LocalAuthentication from 'expo-local-authentication';

export type BiometricStatus = {
  hasHardware: boolean;
  isEnrolled: boolean;
  /** True when the device has *any* lock (biometrics, PIN, pattern or passcode). */
  canLock: boolean;
  label: string;
  supportedTypes: LocalAuthentication.AuthenticationType[];
};

export async function checkBiometricSupport(): Promise<BiometricStatus> {
  try {
    const [hasHardware, isEnrolled, supportedTypes, level] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
      LocalAuthentication.getEnrolledLevelAsync(),
    ]);
    const hasFace = supportedTypes.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
    const label = hasHardware && isEnrolled ? (hasFace ? 'Face ID / face unlock' : 'fingerprint') : 'device passcode';
    return {
      hasHardware,
      isEnrolled,
      canLock: level !== LocalAuthentication.SecurityLevel.NONE,
      label,
      supportedTypes,
    };
  } catch (error) {
    console.warn('[Biometrics] Error checking status:', error);
    return { hasHardware: false, isEnrolled: false, canLock: false, label: 'device passcode', supportedTypes: [] };
  }
}

/**
 * Ask the OS to verify the owner. Falls back to the device PIN/passcode when
 * biometrics aren't set up. If the device has no lock at all we let the person
 * in — otherwise removing their screen lock would lock them out of their data.
 */
export async function authenticateWithBiometrics(promptMessage = 'Unlock CycleWise'): Promise<boolean> {
  try {
    const { canLock } = await checkBiometricSupport();
    if (!canLock) return true;
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      fallbackLabel: 'Use passcode',
      disableDeviceFallback: false,
      cancelLabel: 'Cancel',
    });
    return result.success;
  } catch (error) {
    console.warn('[Biometrics] Authentication prompt failed:', error);
    return false;
  }
}
