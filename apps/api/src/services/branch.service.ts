import type { BranchResponse, CreateBranchInput, UpdateBranchInput } from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';

const BRANCH_SELECT = {
  id: true,
  name: true,
  address: true,
  city: true,
  phone: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

type BranchRow = {
  id: string;
  name: string;
  address: string;
  city: string;
  phone: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export class BranchNotFoundError extends Error {
  constructor() {
    super('Branch not found.');
    this.name = 'BranchNotFoundError';
  }
}

type BranchServiceDependencies = {
  prisma: PrismaClient;
};

function serializeBranch(branch: BranchRow): BranchResponse {
  return {
    id: branch.id,
    name: branch.name,
    address: branch.address,
    city: branch.city,
    phone: branch.phone,
    isActive: branch.isActive,
    createdAt: branch.createdAt.toISOString(),
    updatedAt: branch.updatedAt.toISOString(),
  };
}

function isRecordNotFound(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025';
}

export function createBranchService({ prisma }: BranchServiceDependencies) {
  return {
    async listBranches(clinicId: string): Promise<BranchResponse[]> {
      const branches = await prisma.branch.findMany({
        where: { clinicId },
        orderBy: [{ isActive: 'desc' }, { name: 'asc' }, { id: 'asc' }],
        select: BRANCH_SELECT,
      });

      return branches.map(serializeBranch);
    },

    async createBranch(clinicId: string, input: CreateBranchInput): Promise<BranchResponse> {
      const branch = await prisma.branch.create({
        data: {
          clinicId,
          name: input.name,
          address: input.address,
          city: input.city,
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
        },
        select: BRANCH_SELECT,
      });

      return serializeBranch(branch);
    },

    async updateBranch(
      clinicId: string,
      id: string,
      input: UpdateBranchInput,
    ): Promise<BranchResponse> {
      const data = {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.city !== undefined ? { city: input.city } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      };

      try {
        // Scope update to the authenticated clinic via the composite unique key.
        const branch = await prisma.branch.update({
          where: {
            id_clinicId: {
              id,
              clinicId,
            },
          },
          data,
          select: BRANCH_SELECT,
        });

        return serializeBranch(branch);
      } catch (error) {
        if (isRecordNotFound(error)) {
          throw new BranchNotFoundError();
        }

        throw error;
      }
    },
  };
}
