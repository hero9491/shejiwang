import { editableSettingsObject, isEditableSettingKey } from "./site-settings";

describe("admin site settings", () => {
  it("does not return internal homepage gallery data to the settings form", () => {
    expect(
      editableSettingsObject([
        { key: "contactWechat", value: "creator-wechat" },
        { key: "homeGallery", value: "[]" },
      ])
    ).toEqual({ contactWechat: "creator-wechat" });
  });

  it("accepts contact fields but rejects the internal gallery key", () => {
    expect(isEditableSettingKey("contact")).toBe(true);
    expect(isEditableSettingKey("contactWechat")).toBe(true);
    expect(isEditableSettingKey("homeGallery")).toBe(false);
  });
});
