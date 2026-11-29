import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createResumeStorage, LocalResumeStorage, S3ResumeStorage } from "./resumeStorage.js";

const mockAwsCredentialsProvider = vi.hoisted(() => vi.fn());
vi.mock("@vercel/oidc-aws-credentials-provider", () => ({
  awsCredentialsProvider: mockAwsCredentialsProvider,
}));

const temporaryDirectories: string[] = [];
const mockCredentials = {
  accessKeyId: "test-access-key",
  secretAccessKey: "test-secret-key",
  sessionToken: "test-session-token",
};
const mockCredentialProvider = vi.fn(async () => mockCredentials);

beforeEach(() => {
  mockAwsCredentialsProvider.mockReset().mockReturnValue(mockCredentialProvider);
  mockCredentialProvider.mockClear();
});

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("resume storage", () => {
  it("writes, retrieves, deletes, and rejects unsafe local object keys", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "skillbridge-resumes-"));
    temporaryDirectories.push(directory);
    const storage = new LocalResumeStorage(directory);
    const content = Buffer.from("%PDF-1.7\nprivate test file");

    const key = await storage.put(content);
    expect(await storage.get(key)).toEqual(content);
    await expect(storage.get("../outside.pdf")).rejects.toThrow("Invalid stored resume key");
    await storage.delete(key);
    expect(await storage.get(key)).toBeNull();
  });

  it("keeps local storage available by default in development", () => {
    expect(createResumeStorage({ NODE_ENV: "development" })).toBeInstanceOf(LocalResumeStorage);
  });

  it("uploads, downloads, and deletes private AES256-encrypted PDF objects", async () => {
    expect(() => new S3ResumeStorage({})).toThrow("RESUME_S3_BUCKET and RESUME_S3_REGION");
    const content = Buffer.from("%PDF-1.7\nprivate test file");
    const send = vi.spyOn(S3Client.prototype, "send")
      .mockResolvedValueOnce({} as never)
      .mockResolvedValueOnce({ Body: { transformToByteArray: async () => content } } as never)
      .mockResolvedValueOnce({} as never);
    const storage = new S3ResumeStorage({ RESUME_S3_BUCKET: "private-resumes", RESUME_S3_REGION: "us-east-1" });

    const key = await storage.put(content);
    expect(await storage.get(key)).toEqual(content);
    await storage.delete(key);

    const upload = send.mock.calls[0][0];
    expect(upload).toBeInstanceOf(PutObjectCommand);
    expect((upload as PutObjectCommand).input).toMatchObject({
      Bucket: "private-resumes",
      Key: key,
      ContentType: "application/pdf",
      ServerSideEncryption: "AES256",
    });
    expect((upload as PutObjectCommand).input).not.toHaveProperty("ACL");
    expect(send.mock.calls[1][0]).toBeInstanceOf(GetObjectCommand);
    expect(send.mock.calls[2][0]).toBeInstanceOf(DeleteObjectCommand);
  });

  it("uses Vercel OIDC credentials and Marketplace bucket and region over legacy aliases", async () => {
    const send = vi.spyOn(S3Client.prototype, "send").mockResolvedValueOnce({} as never);
    const storage = new S3ResumeStorage({
      S3_BUCKET_NAME: "vercel-private-resumes",
      AWS_ROLE_ARN: "arn:aws:iam::123456789012:role/SkillBridge",
      AWS_REGION: "eu-west-1",
      AWS_RESOURCE_ARN: "arn:aws:s3:::vercel-private-resumes",
      AWS_ACCOUNT_ID: "123456789012",
      RESUME_S3_BUCKET: "legacy-bucket",
      RESUME_S3_REGION: "us-east-1",
      RESUME_S3_FORCE_PATH_STYLE: "true",
    });

    await storage.put(Buffer.from("%PDF-1.7\nprivate test file"));

    expect(mockAwsCredentialsProvider).toHaveBeenCalledWith({
      roleArn: "arn:aws:iam::123456789012:role/SkillBridge",
      audience: "sts.amazonaws.com",
    });
    expect((send.mock.calls[0][0] as PutObjectCommand).input).toMatchObject({
      Bucket: "vercel-private-resumes",
      ContentType: "application/pdf",
    });
    const client = send.mock.contexts[0] as S3Client;
    expect(await client.config.region()).toBe("eu-west-1");
    expect(await client.config.credentials()).toEqual(mockCredentials);
    expect(mockCredentialProvider).toHaveBeenCalledOnce();
  });

  it("uses the requested KMS key and refuses local storage in production", async () => {
    const send = vi.spyOn(S3Client.prototype, "send").mockResolvedValue({} as never);
    const storage = new S3ResumeStorage({
      RESUME_S3_BUCKET: "private-resumes",
      RESUME_S3_REGION: "us-east-1",
      RESUME_S3_KMS_KEY_ID: "kms-key-id",
    });
    await storage.put(Buffer.from("%PDF-1.7"));

    expect((send.mock.calls[0][0] as PutObjectCommand).input).toMatchObject({
      ServerSideEncryption: "aws:kms",
      SSEKMSKeyId: "kms-key-id",
    });
    expect(() => createResumeStorage({ NODE_ENV: "production" })).toThrow("Production requires RESUME_STORAGE_PROVIDER=s3");
    expect(() => createResumeStorage({ NODE_ENV: "production", RESUME_STORAGE_PROVIDER: "local" })).toThrow("Production requires RESUME_STORAGE_PROVIDER=s3");
    expect(() => new S3ResumeStorage({
      NODE_ENV: "production",
      RESUME_S3_BUCKET: "private-resumes",
      RESUME_S3_REGION: "us-east-1",
      RESUME_S3_ENDPOINT: "http://storage.internal",
    })).toThrow("RESUME_S3_ENDPOINT must use HTTPS in production");
  });

  it("requires complete Vercel OIDC settings instead of falling back to legacy aliases", () => {
    expect(() => new S3ResumeStorage({
      NODE_ENV: "production",
      VERCEL: "1",
      RESUME_S3_BUCKET: "legacy-bucket",
      RESUME_S3_REGION: "us-east-1",
    })).toThrow("Vercel S3 OIDC configuration is missing S3_BUCKET_NAME, AWS_REGION, AWS_ROLE_ARN");
    expect(() => new S3ResumeStorage({
      S3_BUCKET_NAME: "vercel-private-resumes",
      AWS_REGION: "eu-west-1",
      RESUME_S3_BUCKET: "legacy-bucket",
      RESUME_S3_REGION: "us-east-1",
    })).toThrow("Vercel S3 OIDC configuration is missing AWS_ROLE_ARN");
  });

  it("rejects custom endpoints and unsafe keys for Vercel OIDC storage", async () => {
    expect(() => new S3ResumeStorage({
      S3_BUCKET_NAME: "vercel-private-resumes",
      AWS_ROLE_ARN: "arn:aws:iam::123456789012:role/SkillBridge",
      AWS_REGION: "eu-west-1",
      RESUME_S3_ENDPOINT: "https://custom.example",
    })).toThrow("RESUME_S3_ENDPOINT must not be set");

    const send = vi.spyOn(S3Client.prototype, "send").mockResolvedValue({} as never);
    const storage = new S3ResumeStorage({
      S3_BUCKET_NAME: "vercel-private-resumes",
      AWS_ROLE_ARN: "arn:aws:iam::123456789012:role/SkillBridge",
      AWS_REGION: "eu-west-1",
    });
    await expect(storage.get("../outside.pdf")).rejects.toThrow("Invalid stored resume key");
    await expect(storage.delete("not-a-pdf.txt")).rejects.toThrow("Invalid stored resume key");
    expect(send).not.toHaveBeenCalled();
  });

  it("treats a missing S3 key as absent but propagates permission failures", async () => {
    const networkError = new Error("Network connection failed");
    const send = vi.spyOn(S3Client.prototype, "send")
      .mockRejectedValueOnce({ name: "NoSuchKey" } as never)
      .mockRejectedValueOnce(Object.assign(new Error("Access denied"), { name: "AccessDenied" }) as never)
      .mockRejectedValueOnce(networkError as never);
    const storage = new S3ResumeStorage({ RESUME_S3_BUCKET: "private-resumes", RESUME_S3_REGION: "us-east-1" });

    await expect(storage.get("missing.pdf")).resolves.toBeNull();
    await expect(storage.get("private.pdf")).rejects.toThrow("Access denied");
    await expect(storage.get("network.pdf")).rejects.toBe(networkError);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("continues supporting non-Vercel S3-compatible endpoint and path-style configuration", async () => {
    const send = vi.spyOn(S3Client.prototype, "send").mockResolvedValueOnce({} as never);
    const storage = new S3ResumeStorage({
      RESUME_S3_BUCKET: "local-compatible-bucket",
      RESUME_S3_REGION: "us-east-1",
      RESUME_S3_ENDPOINT: "http://localhost:9000",
      RESUME_S3_FORCE_PATH_STYLE: "true",
    });

    await storage.put(Buffer.from("%PDF-1.7"));

    expect((send.mock.calls[0][0] as PutObjectCommand).input.Bucket).toBe("local-compatible-bucket");
    expect((send.mock.contexts[0] as S3Client).config.forcePathStyle).toBe(true);
    expect(mockAwsCredentialsProvider).not.toHaveBeenCalled();
  });
});
