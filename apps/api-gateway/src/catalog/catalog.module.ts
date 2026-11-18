import { Module } from '@nestjs/common';
import { MoviesService } from './movies.service';
import { MoviesController } from './movies.controller';
import { TheatresService } from './theatres.service';
import { TheatresController } from './theatres.controller';
import { ShowsService } from './shows.service';
import { ShowsController } from './shows.controller';

@Module({
  controllers: [MoviesController, TheatresController, ShowsController],
  providers: [MoviesService, TheatresService, ShowsService],
  exports: [MoviesService, TheatresService, ShowsService],
})
export class CatalogModule {}
