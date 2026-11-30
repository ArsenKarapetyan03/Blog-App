"use strict";

/** @type {import('sequelize-cli').Migration} */
export default {
    async up(queryInterface, Sequelize) {
        await queryInterface.addColumn("Users", "stripeCustomerId", {
            type: Sequelize.STRING,
            allowNull: true,
            unique: true,
        });
    },Sequelize

    async down(queryInterface) {
        await queryInterface.removeColumn("Users", "stripeCustomerId");
    },
};
