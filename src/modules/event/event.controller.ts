import type { Request, Response } from 'express';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';
import type { CreateEventInput, UpdateEventInput } from './event.schema';
import * as eventService from './event.service';

function requireUser(req: Request) {
  if (!req.user) {
    throw new AppError(401, 'Authentication required');
  }
  return req.user;
}

export async function createEvent(req: Request, res: Response): Promise<void> {
  const user = requireUser(req);
  const event = await eventService.createEvent(req.body as CreateEventInput, user.id);
  sendSuccess(res, 201, 'Event created successfully', event);
}

export async function listEvents(req: Request, res: Response): Promise<void> {
  const search = typeof req.query.search === 'string' ? req.query.search : undefined;
  const events = await eventService.listEvents(search);
  sendSuccess(res, 200, 'Events retrieved successfully', events);
}

export async function getEvent(req: Request, res: Response): Promise<void> {
  const event = await eventService.getEvent(Number(req.params.id));
  sendSuccess(res, 200, 'Event retrieved successfully', event);
}

export async function updateEvent(req: Request, res: Response): Promise<void> {
  const user = requireUser(req);
  const event = await eventService.updateEvent(
    Number(req.params.id),
    user,
    req.body as UpdateEventInput,
  );
  sendSuccess(res, 200, 'Event updated successfully', event);
}

export async function deleteEvent(req: Request, res: Response): Promise<void> {
  const user = requireUser(req);
  await eventService.deleteEvent(Number(req.params.id), user);
  sendSuccess(res, 200, 'Event deleted successfully', null);
}
