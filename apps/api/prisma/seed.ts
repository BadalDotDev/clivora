
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/prisma";

async function main() {
    const email = process.env.PLATFORM_ADMIN_EMAIL
        ?.trim()
        .toLowerCase();

    if (!email) {
        throw new Error("PLATFORM_ADMIN_EMAIL is not configured");
    }

    // Check whether this administrator already exists.
    const existingUser = await prisma.user.findUnique({
        where: { email },
    });

    if (existingUser) {
        // Never silently promote another user to platform admin.
        if (
            existingUser.role !== "platform_admin" ||
            existingUser.clinicId !== null
        ) {
            throw new Error(
                "This email already belongs to a non-platform-admin user."
            );
        }

        console.log("Platform administrator already exists.");
        return;
    }

    const password = process.env.PLATFORM_ADMIN_PASSWORD;

    if (!password || password.length < 12) {
        throw new Error(
            "PLATFORM_ADMIN_PASSWORD must contain at least 12 characters."
        );
    }

    // Convert the original password into a secure hash.
    const passwordHash = await hash(password, 12);

    // Create the initial platform administrator.
    const admin = await prisma.user.create({
        data: {
            email,
            passwordHash,
            role: "platform_admin",
            clinicId: null,
        },
        select: {
            id: true,
            email: true,
            role: true,
        },
    });

    console.log("Platform administrator created:");
    console.log(admin);
}

main()
    .catch((error) => {
        console.error("Seeding failed:", error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
