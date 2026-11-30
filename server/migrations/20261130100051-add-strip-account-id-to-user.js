"use strict";

/** @type {import('sequelize-cli').Migration} */
export default {
    async up(queryInterface, Sequelize) {
        await queryInterface.addColumn("Users", "stripeAccountId", {
            type: Sequelize.STRING,
            allowNull: true,
            unique: true,
        });
    },

    async down(queryInterface) {
        await queryInterface.removeColumn("Users", "stripeAccountId");
    },
}