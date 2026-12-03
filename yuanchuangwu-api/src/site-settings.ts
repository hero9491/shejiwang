export const editableSettingKeys = ["disclaimer", "privacy", "contact", "contactWechat", "icp"] as const;

const editableSettingKeySet = new Set<string>(editableSettingKeys);

export const isEditableSettingKey = (key: string) => editableSettingKeySet.has(key);

export const editableSettingsObject = (settings: Array<{ key: string; value: string }>) =>
  Object.fromEntries(settings.filter(item => isEditableSettingKey(item.key)).map(item => [item.key, item.value]));
