import { Component, OnDestroy, OnInit, Output } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ChatListComponent } from './components/chat-list/chat-list.component';
import { ChatDetailsComponent } from './components/chat-details/chat-details.component';
import { ChatWindowComponent } from './components/chat-window/chat-window.component';
import { Conversation } from '../../../../core/models/conversation.model';
import { CommonModule } from '@angular/common';
import { SocketService } from '../../../../core/services/chat/socketio/socket.service';
import {
  ClientToServerEventsEnum,
  ServerToClientEventsEnum,
} from '../../../../core/models/socket-event.enum';
import { Subject, takeUntil, filter, distinctUntilChanged, take } from 'rxjs';
import { Store } from '@ngrx/store';
import {
  addLocalMessage,
  updateMessageStatus,
} from '../../../../core/services/messages/ngrx/messages.actions';
import {
  changeTriggerdChatBot,
  NewConversationReceived,
  resetUnreadCount,
  sortConversations,
  updateConversationExpiration,
  updateConversationStatusLocally,
  updateConversationUserAssignment,
  updateLastMessage,
} from '../../../../core/services/conversations/ngrx/conversations.actions';
import { loadUsers } from '../../../../core/services/user-management/ngrx/user-management.actions';
import { ConversationStateService } from './components/conversation.state.service';
import { getChatbotsMetaData } from '../../../../core/services/chatbot/ngrx/chatbot.actions';
import * as SocketActions from '../../../../core/services/chat/ngrx/socket.actions';
import { TranslatePipe } from '../../../../core/pipes/translate.pipe';

@Component({
  selector: 'app-team-inbox',
  imports: [
    ChatWindowComponent,
    ChatListComponent,
    ChatDetailsComponent,
    CommonModule,
    TranslatePipe,
  ],
  templateUrl: './team-inbox.component.html',
  styleUrl: './team-inbox.component.css',
})
export class TeamInboxComponent implements OnInit, OnDestroy {
  selectedConversation: Conversation | null = null;
  expiryTime: string | null = null;
  is_expired: boolean = false;
  reset_counter: number = 0;
  private destroy$ = new Subject<void>();
  private notificationSound = new Audio('/assets/tech-gate-noti.mp3');
  @Output() conversationSelected = new Subject<Conversation>();
  i: number = 0;
  constructor(
    private socketService: SocketService,
    private store: Store,
    private conversationState: ConversationStateService,
    private route: ActivatedRoute,
    private router: Router
  ) { }
  private parseTimestamp(timestamp: any): number {
    if (!timestamp) return Date.now();
    
    // Handle numeric timestamps (seconds or milliseconds)
    if (typeof timestamp === 'number') {
      return timestamp < 10000000000 ? timestamp * 1000 : timestamp;
    }
    
    // Handle string timestamps
    if (typeof timestamp === 'string') {
      // Check if it's a pure numeric string
      if (/^\d+$/.test(timestamp)) {
        const ts = parseInt(timestamp, 10);
        return ts < 10000000000 ? ts * 1000 : ts;
      }
      
      // Handle ISO 8601 strings (e.g., "2026-07-08T15:30:00+00:00" or "2026-07-08T15:30:00Z")
      // Parse as UTC and return milliseconds timestamp
      const date = new Date(timestamp);
      if (!isNaN(date.getTime())) {
        return date.getTime();
      }
    }
    
    // Fallback: try to parse as Date
    const date = new Date(timestamp);
    return isNaN(date.getTime()) ? Date.now() : date.getTime();
  }
  ngOnInit() {
    // Establish the realtime socket connection as soon as the Team Inbox
    // loads (not only via the auth guard, which may have run before the
    // user's ADMINISTRATOR role was available). Idempotent if already connected.
    this.store.dispatch(SocketActions.connectSocket());
    this.listenForEvents();
    this.store.dispatch(loadUsers({ query: '', page: 1, limit: 100 }));
    this.store.dispatch(getChatbotsMetaData({
      page: 1,
      limit: 1000,
      search: ''
    }));

    // Handle deep-link navigation from notifications
    // Use take(1) to ensure this only fires once per conversationId
    this.route.queryParams
      .pipe(
        takeUntil(this.destroy$),
        filter(params => !!params['conversationId']),
        take(1)
      )
      .subscribe(params => {
        const conversationId = params['conversationId'];
        // Clear the query param immediately to prevent re-triggering
        this.router.navigate([], {
          relativeTo: this.route,
          queryParams: {},
          replaceUrl: true
        });
        // Set pending conversation for chat-list to pick up
        this.conversationState.setPendingConversationId(conversationId);
      });
  }

  onSelectConversation(conversation: Conversation) {
    if (this.selectedConversation) {
      this.socketService.emit(ClientToServerEventsEnum.LeaveConversation, {
        conversation_id: this.selectedConversation.id,
      });
      this.selectedConversation = null;
      this.expiryTime = null;
      this.is_expired = false;
      this.reset_counter = 0;
    }

    this.selectedConversation = conversation;
    this.conversationState.setActiveConversation(conversation);

    if (conversation.id) {
      this.socketService.emit(ClientToServerEventsEnum.JoinConversation, {
        conversation_id: conversation.id,
      });
      this.expiryTime = conversation.conversation_expiration_time;
      this.is_expired = conversation.conversation_is_expired;
    }
  }

  private listenForEvents() {

    this.socketService
      .on(ServerToClientEventsEnum.NewConversationReceived)
      .pipe(takeUntil(this.destroy$))
      .subscribe((conversation: any) => {
        this.store.dispatch(NewConversationReceived({ conversation }));
        this.store.dispatch(
          sortConversations({ conversationId: conversation.id })
        );

        this.notificationSound.play().catch(() => { });
      });

    this.socketService
      .on(ServerToClientEventsEnum.BusinessGroupMessageReceived)
      .pipe(takeUntil(this.destroy$))
      .subscribe((msg: any) => {
        this.store.dispatch(
          sortConversations({ conversationId: msg.conversation_id })
        );
        this.store.dispatch(
          updateLastMessage({
            conversationId: msg.conversation_id,
            lastMessage: msg.last_message_content === Object(msg.last_message_content) ? 'Chatbot' : msg.last_message_content,
            lastMessageTimestamp:  this.parseTimestamp(msg.last_message_time),
            unreadCount: msg.unread_count,
          })
        );
        if (
          this.selectedConversation === null ||
          msg.conversation_id !== this.selectedConversation?.id
        ) {
          this.notificationSound.play().catch(() => { });
        }
      });

    this.socketService
      .on(ServerToClientEventsEnum.ConversationJoined)
      .pipe(takeUntil(this.destroy$))
      .subscribe((conversation: any) => {
        this.store.dispatch(
          updateConversationExpiration({
            conversationId: conversation.conversation_id,
            expirationTime: conversation.expiration_time,
            isExpired: conversation.is_conversation_expired,
          })
        );
        this.store.dispatch(
          resetUnreadCount({ conversationId: conversation.conversation_id })
        );
        this.reset_counter = 0;
        this.expiryTime = conversation.expiration_time;
        this.is_expired = conversation.is_conversation_expired;
      });

    this.socketService
      .on(ServerToClientEventsEnum.ConversationMessageReceived)
      .pipe(takeUntil(this.destroy$))
      .subscribe((msg: any) => {
        // Ensure consistent timestamp format (milliseconds)
        const timestamp = this.parseTimestamp(msg.message.created_at);
        msg.message.created_at = timestamp;
        
        // Add message with deduplication check
        this.store.dispatch(addLocalMessage({ message: msg.message }));

        if (msg.is_from_contact) {
          this.store.dispatch(
            updateConversationExpiration({
              conversationId: msg.conversation_id,
              expirationTime: '24:00:00',
              isExpired: false,
              isFromContact: true,
            })
          );
          this.reset_counter++;
          this.expiryTime = '24:00:00';
          this.is_expired = false;
        }
      });

    this.socketService
      .on(ServerToClientEventsEnum.ConversationMessageStatus)
      .pipe(takeUntil(this.destroy$))
      .subscribe((status: any) => {
        this.store.dispatch(
          updateMessageStatus({
            message_id: status.message_id,
            status: status.status,
          })
        );
      });

    this.socketService
      .on(ServerToClientEventsEnum.ConversationStatus)
      .pipe(takeUntil(this.destroy$))
      .subscribe((status: any) => {
        this.store.dispatch(
          updateConversationStatusLocally({
            conversationId: status.conversation_id,
            status: status.status.toLowerCase(),
          })
        );
      });

    this.socketService
      .on(ServerToClientEventsEnum.ConversationUserAssignment)
      .pipe(takeUntil(this.destroy$))
      .subscribe((assignment: any) => {
        this.store.dispatch(
          updateConversationUserAssignment({
            conversationId: assignment.conversation_id,
            userId: assignment.assigned_to,
          })
        );
        this.store.dispatch(
          addLocalMessage({
            message: {
              message_type: 'assign',
              content: {
                message: assignment.assignment_message.content.message,
              },
            },
          })
        );
      });

    this.socketService
      .on(ServerToClientEventsEnum.ChatbotTriggered)
      .pipe(takeUntil(this.destroy$))
      .subscribe((data: any) => {
        this.store.dispatch(changeTriggerdChatBot({
          conversationId: data.conversation_id, isTriggered: data.chatbot_triggered
        }));
      });

  }

  ngOnDestroy() {
    if (this.selectedConversation) {
      this.socketService.emit(ClientToServerEventsEnum.LeaveConversation, {
        conversation_id: this.selectedConversation.id,
      });
      this.selectedConversation = null;
      this.expiryTime = null;
      this.is_expired = false;
      this.reset_counter = 0;
    }
    this.destroy$.next();
    this.destroy$.complete();
    this.conversationState.setActiveConversation(null);

  }
}
