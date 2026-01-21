export interface EventHandler {
  handleEvent(event: any): Promise<void>;
}

