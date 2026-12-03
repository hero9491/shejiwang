import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { BountyDto, RegisterDto, WorkDto } from "./dtos";

describe("request DTO validation", () => {
  it("rejects an empty work", async () => {
    expect(await validate(plainToInstance(WorkDto, {}))).not.toHaveLength(0);
  });

  it("accepts a valid bounty", async () => {
    const dto = plainToInstance(BountyDto, { title: "开发需求", category: "应用开发", budget: 1000, content: "需求内容", wechat: "demo" });
    expect(await validate(dto)).toHaveLength(0);
  });

  it("rejects an empty account", async () => {
    expect(await validate(plainToInstance(RegisterDto, { username: "", password: "" }))).not.toHaveLength(0);
  });
});
