// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {DungeonEscapeTestBase} from "./DungeonEscape.Base.t.sol";
import {DungeonEscape} from "../DungeonEscape.sol";

/// @dev A trapped (or expired) pending door is closed by enter(), so a retry needs one transaction.
contract DungeonEscapeRetryTest is DungeonEscapeTestBase {
    function _approve(address p, uint256 amount) internal {
        usdc.mint(p, amount);
        vm.prank(p);
        usdc.approve(address(game), amount);
    }

    function test_enterAfterTrapClosesOldRunAndStartsNew() public {
        _enter(alice, STAKE);
        _pick(alice, false);
        (uint8 status,,) = game.pendingState(alice);
        assertEq(status, 3);
        uint256 reservedBefore = game.reservedPayouts();

        _approve(alice, STAKE);
        vm.prank(alice);
        game.enter(STAKE);

        assertTrue(_active(alice));
        assertEq(_cleared(alice), 0);
        assertEq(_runId(alice), 2);
        // The old run's reservation was released and the new one taken.
        assertEq(game.reservedPayouts(), reservedBefore);
        (uint32 runs_,,,,) = game.stats(alice);
        assertEq(runs_, 2);
    }

    function test_enterAfterExpiryClosesOldRun() public {
        _enter(alice, STAKE);
        _pick(alice, true);
        vm.roll(block.number + game.REVEAL_WINDOW() + 1);
        (uint8 status,,) = game.pendingState(alice);
        assertEq(status, 4);

        _approve(alice, STAKE);
        vm.prank(alice);
        game.enter(STAKE);
        assertEq(_runId(alice), 2);
        assertEq(_cleared(alice), 0);
    }

    function test_enterStillRevertsWhenPendingDoorIsSafe() public {
        _enter(alice, STAKE);
        _pick(alice, true);
        _approve(alice, STAKE);
        vm.prank(alice);
        vm.expectRevert(DungeonEscape.RunAlreadyActive.selector);
        game.enter(STAKE);
    }

    function test_enterStillRevertsWhenPendingDoorIsWaiting() public {
        _enter(alice, STAKE);
        vm.prank(alice);
        game.pick(1);
        _approve(alice, STAKE);
        vm.prank(alice);
        vm.expectRevert(DungeonEscape.RunAlreadyActive.selector);
        game.enter(STAKE);
    }

    function test_enterStillRevertsWithoutPendingDoor() public {
        _enter(alice, STAKE);
        _approve(alice, STAKE);
        vm.prank(alice);
        vm.expectRevert(DungeonEscape.RunAlreadyActive.selector);
        game.enter(STAKE);
    }

    function test_getLegendsReturnsTenSlots() public view {
        assertEq(game.getLegends().length, 10);
    }
}
